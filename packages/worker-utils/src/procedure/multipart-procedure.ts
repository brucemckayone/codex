/**
 * Multipart Procedure Function
 *
 * Extension of procedure() that handles multipart form-data requests (file uploads).
 * Provides the same security guarantees as procedure() while supporting:
 * - File uploads via FormData
 * - File validation (MIME type, size)
 * - Zod validation for non-file form fields
 *
 * This ensures file upload endpoints benefit from:
 * - Consistent auth/validation via policy enforcement
 * - Rate limiting
 * - Standard error handling
 * - Service injection
 *
 * @example
 * ```typescript
 * app.post('/api/organizations/:id/settings/branding/logo',
 *   multipartProcedure({
 *     policy: { auth: 'required', requireOrgManagement: true },
 *     input: { params: orgIdParamSchema },
 *     files: {
 *       logo: {
 *         required: true,
 *         maxSize: 5 * 1024 * 1024, // 5MB
 *         allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
 *       },
 *     },
 *     handler: async (ctx) => {
 *       const logoFile = ctx.files.logo;
 *       return await ctx.services.settings.uploadLogo(logoFile);
 *     },
 *   })
 * );
 * ```
 */

import type { ObservabilityClient } from '@codex/observability';
import { mapErrorToResponse, ValidationError } from '@codex/service-errors';
import type { HonoEnv } from '@codex/shared-types';
import {
  detectImageMimeType,
  isSniffableImageMimeType,
  validateImageSignature,
} from '@codex/validation';
import type { Context } from 'hono';
import { resolveCacheControl, validateInput } from './helpers';
import type {
  CachePolicyRule,
  InputSchema,
  ProcedureContext,
  ProcedurePolicy,
  ServiceRegistry,
} from './types';
import {
  buildBaseProcedureContext,
  createBackgroundTracker,
  runUploadOrchestration,
  sendUploadResponse,
} from './upload-shared';

// ============================================================================
// Types
// ============================================================================

/**
 * File field configuration
 */
export interface FileFieldConfig {
  /** Whether this file is required */
  required?: boolean;
  /** Maximum file size in bytes */
  maxSize?: number;
  /** Allowed MIME types */
  allowedMimeTypes?: readonly string[];
  /** Custom error message for invalid file type */
  invalidTypeMessage?: string;
  /** Custom error message for file too large */
  fileTooLargeMessage?: string;
}

/**
 * File validation schema - maps field names to file configs
 */
export type FileSchema = Record<string, FileFieldConfig>;

/**
 * Validated file data returned to handler
 */
export interface ValidatedFile {
  /** File name */
  name: string;
  /** MIME type */
  type: string;
  /** File size in bytes */
  size: number;
  /** File content as ArrayBuffer */
  buffer: ArrayBuffer;
}

/**
 * Infer file types from schema
 */
export type InferFiles<T extends FileSchema | undefined> = T extends FileSchema
  ? {
      [K in keyof T]: T[K]['required'] extends true
        ? ValidatedFile
        : ValidatedFile | undefined;
    }
  : Record<string, never>;

/**
 * Context with file data
 */
export interface MultipartProcedureContext<
  TPolicy extends ProcedurePolicy = { auth: 'required' },
  TInput extends InputSchema | undefined = undefined,
  TFiles extends FileSchema | undefined = undefined,
> extends Omit<ProcedureContext<TPolicy, TInput>, 'services'> {
  /** Validated files from the form data */
  files: InferFiles<TFiles>;
  /** Service registry */
  services: ServiceRegistry;
}

/**
 * Multipart procedure configuration
 */
export interface MultipartProcedureConfig<
  TPolicy extends ProcedurePolicy = { auth: 'required' },
  TInput extends InputSchema | undefined = undefined,
  TFiles extends FileSchema | undefined = undefined,
  TOutput = unknown,
> {
  /**
   * Security policy configuration. Intersected with `CachePolicyRule` so an
   * illegal `cache` / `auth` pairing is a type error — see `types.ts`.
   */
  policy?: TPolicy & CachePolicyRule<TPolicy>;
  /** Input validation schemas (for URL params/query) */
  input?: TInput;
  /** File field configurations */
  files?: TFiles;
  /** Handler function with fully typed context */
  handler: (
    ctx: MultipartProcedureContext<TPolicy, TInput, TFiles>
  ) => Promise<TOutput>;
  /** Success HTTP status code */
  successStatus?: 200 | 201 | 204;
}

// ============================================================================
// File Validation Errors
// ============================================================================

class FileTooLargeError extends ValidationError {
  constructor(
    public fieldName: string,
    public actualSize: number,
    public maxSize: number
  ) {
    super(
      `File '${fieldName}' exceeds maximum size of ${Math.round(maxSize / 1024 / 1024)}MB`
    );
    this.name = 'FileTooLargeError';
  }
}

/** What people call each format; the forms show a refusal's words as they are. */
const FORMAT_NAMES: Readonly<Record<string, string>> = {
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'image/webp': 'WebP',
  'image/gif': 'GIF',
  'image/svg+xml': 'SVG',
};

/** The refusal in plain words, naming only formats this field takes. */
function unreadableFileWords(allowedTypes: readonly string[]): string {
  const names = allowedTypes.map((type) => FORMAT_NAMES[type] ?? type);
  const last = names.pop();
  const formats = names.length > 0 ? `${names.join(', ')} or ${last}` : last;
  return `This file is not a picture that can be read. Save it again as ${formats}, and choose it once more.`;
}

/**
 * The file is not of a kind this field takes. The words are for the person who
 * chose it; the field and the type go in `context`, and from there to the log.
 */
class UnreadableFileError extends ValidationError {
  constructor(
    fieldName: string,
    declaredType: string,
    allowedTypes: readonly string[],
    reason: 'type-not-allowed' | 'bytes-do-not-match-type'
  ) {
    super(unreadableFileWords(allowedTypes), {
      field: fieldName,
      declaredType,
      reason,
    });
    this.name = 'UnreadableFileError';
  }
}

class InvalidFileTypeError extends UnreadableFileError {
  constructor(
    fieldName: string,
    actualType: string,
    allowedTypes: readonly string[]
  ) {
    super(fieldName, actualType, allowedTypes, 'type-not-allowed');
    this.name = 'InvalidFileTypeError';
  }
}

/**
 * The declared raster type is allowed, but the bytes do not carry that
 * format's signature — e.g. SVG/HTML markup labelled `image/png`. Accepting it
 * would let unsanitised markup skip the SVG path (Codex-r85jo.4).
 */
class FileContentMismatchError extends UnreadableFileError {
  constructor(
    fieldName: string,
    declaredType: string,
    allowedTypes: readonly string[]
  ) {
    super(fieldName, declaredType, allowedTypes, 'bytes-do-not-match-type');
    this.name = 'FileContentMismatchError';
  }
}

class MissingFileError extends ValidationError {
  constructor(public fieldName: string) {
    super(`Required file '${fieldName}' is missing`);
    this.name = 'MissingFileError';
  }
}

// ============================================================================
// Main Multipart Procedure
// ============================================================================

/**
 * Create a multipart form-data procedure handler
 *
 * Extends procedure() with:
 * - FormData parsing
 * - File validation (size, MIME type)
 * - Typed file access in handler
 *
 * Maintains all standard procedure() guarantees:
 * - Policy enforcement (auth, RBAC, org membership)
 * - Input validation for params/query
 * - Error handling
 * - Service injection
 */
export function multipartProcedure<
  const TPolicy extends ProcedurePolicy = { auth: 'required' },
  TInput extends InputSchema | undefined = undefined,
  TFiles extends FileSchema | undefined = undefined,
  TOutput = unknown,
>(
  config: MultipartProcedureConfig<TPolicy, TInput, TFiles, TOutput>
): (c: Context<HonoEnv>) => Promise<Response> {
  const {
    policy = { auth: 'required' } as TPolicy,
    input,
    files: fileSchema,
    handler,
    successStatus = 200,
  } = config;

  return async (c: Context<HonoEnv>) => {
    const obs = c.get('obs') as ObservabilityClient | undefined;
    let cleanup: (() => Promise<void>) | undefined;

    // Handler-registered background work (ctx.background); cleanup is
    // chained after it settles. See createBackgroundTracker.
    const tracker = createBackgroundTracker();

    try {
      // Policy enforcement + service registry (shared scaffold).
      const orchestration = await runUploadOrchestration(
        c,
        policy,
        obs,
        tracker.background
      );
      cleanup = orchestration.cleanup;

      // URL params/query — body is FormData, parsed below.
      const validatedInput = await validateInput(c, input, false);

      // Multipart-specific step: parse FormData + validate per-field.
      const formData = await c.req.formData();
      const validatedFiles = await validateFiles(formData, fileSchema);

      const ctx: MultipartProcedureContext<TPolicy, TInput, TFiles> = {
        ...buildBaseProcedureContext<TPolicy, TInput>(
          c,
          orchestration.organizationId,
          validatedInput,
          orchestration.registry,
          obs,
          tracker.background
        ),
        files: validatedFiles as InferFiles<TFiles>,
      };

      const result = await handler(ctx);
      // Declared cache preset, applied centrally — see procedure.ts Step 6 for
      // why only the success path carries it.
      c.header('Cache-Control', resolveCacheControl(policy));
      return sendUploadResponse(c, result, successStatus);
    } catch (error) {
      // The mapper logs no 400, and this one's words no longer say the type.
      if (error instanceof UnreadableFileError) {
        obs?.warn('Upload refused: not a readable picture', error.context);
      }
      const { statusCode, response } = mapErrorToResponse(error, { obs });
      return c.json(response, statusCode);
    } finally {
      // Chained after ctx.background work — see createBackgroundTracker.
      if (cleanup) {
        const runCleanup = cleanup;
        c.executionCtx.waitUntil(tracker.settled().then(() => runCleanup()));
      }
    }
  };
}

// ============================================================================
// File Validation Helper
// ============================================================================

export async function validateFiles<T extends FileSchema | undefined>(
  formData: FormData,
  schema: T
): Promise<InferFiles<T>> {
  if (!schema) {
    return {} as InferFiles<T>;
  }

  const result: Record<string, ValidatedFile | undefined> = {};

  for (const [fieldName, config] of Object.entries(schema)) {
    const file = formData.get(fieldName);

    // Check if file exists
    if (!file || !((file as unknown) instanceof File)) {
      if (config.required) {
        throw new MissingFileError(fieldName);
      }
      result[fieldName] = undefined;
      continue;
    }

    const validFile = file as unknown as File;

    // Validate file size FIRST — `File.size` is known from the multipart
    // headers, so we reject oversized uploads before reading the body into
    // memory (a full read of a near-limit file would otherwise risk OOM).
    if (config.maxSize && validFile.size > config.maxSize) {
      throw new FileTooLargeError(fieldName, validFile.size, config.maxSize);
    }

    // Read file content (size is now bounded by the check above).
    const buffer = await validFile.arrayBuffer();

    // Resolve the effective MIME type against the allowlist. When the declared
    // `File.type` is missing or the generic multipart default —
    // `application/octet-stream`, which workerd emits when a File whose `.type`
    // was empty is serialised across a worker→worker fetch — we fall back to
    // sniffing the magic bytes. Without this, a valid image whose Content-Type
    // was stripped upstream (e.g. the SvelteKit→identity avatar re-forward) is
    // wrongly rejected as an invalid type. Sniffing only *accepts* a type the
    // caller already allows, so it cannot smuggle a non-image past the
    // allowlist.
    let effectiveType = validFile.type;
    const bytes = new Uint8Array(buffer);
    if (
      config.allowedMimeTypes &&
      !config.allowedMimeTypes.includes(effectiveType) &&
      (effectiveType === '' || effectiveType === 'application/octet-stream')
    ) {
      const sniffedType = detectImageMimeType(bytes);
      if (sniffedType && config.allowedMimeTypes.includes(sniffedType)) {
        effectiveType = sniffedType;
      }
    }

    // A declared raster type is a claim the bytes can prove: verify it.
    // Otherwise SVG/HTML markup labelled `image/png` passes the allowlist,
    // misses the downstream sanitiser (which dispatches on
    // `image/svg+xml`) and is stored verbatim (Codex-r85jo.4). A declared
    // `image/svg+xml` has no reliable signature (BOM, comments, doctype may
    // precede `<svg`), so it is left to the SVG sanitiser that type selects.
    if (
      config.allowedMimeTypes?.includes(effectiveType) &&
      isSniffableImageMimeType(effectiveType) &&
      !validateImageSignature(bytes, effectiveType)
    ) {
      throw new FileContentMismatchError(
        fieldName,
        effectiveType,
        config.allowedMimeTypes
      );
    }

    // Validate the resolved MIME type against the allowlist.
    if (
      config.allowedMimeTypes &&
      !config.allowedMimeTypes.includes(effectiveType)
    ) {
      throw new InvalidFileTypeError(
        fieldName,
        // Report what actually arrived on the wire (pre-sniff) so logs reflect
        // the real cause, e.g. an empty or `application/octet-stream` type.
        validFile.type,
        config.allowedMimeTypes
      );
    }

    result[fieldName] = {
      name: validFile.name,
      type: effectiveType,
      size: validFile.size,
      buffer,
    };
  }

  return result as InferFiles<T>;
}
