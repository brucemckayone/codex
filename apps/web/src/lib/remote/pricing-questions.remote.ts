/**
 * A space's own questions under its plans, for whoever reads its pricing page
 * (Codex-a66cp). The studio's page reads them from the settings, which a buyer
 * may not (`getPricingFaq`, branding.remote).
 */
import type { PricingFaqItem } from '@codex/validation';
import { z } from 'zod';
import { getRequestEvent, query } from '$app/server';
import { logger } from '$lib/observability';
import { createServerApi } from '$lib/server/api';
import { apiErrorFields } from '$lib/server/read-failure';

/**
 * Three answers: the space's own, in their order; an empty list, it wrote
 * none; null, they could not be read. Never throws.
 */
export const getPricingQuestions = query(
  z.string().min(1).max(255),
  async (slug): Promise<PricingFaqItem[] | null> => {
    const { platform, cookies } = getRequestEvent();
    try {
      const api = createServerApi(platform, cookies);
      const { questions } = await api.org.getPublicPricingQuestions(slug);
      return questions;
    } catch (error) {
      // Anybody can ask this, of any name, so a refusal is never an alert.
      logger.warn('Pricing questions not loaded', {
        slug,
        ...apiErrorFields(error).fields,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }
);
