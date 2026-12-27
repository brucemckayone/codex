/** Whose upload made a picture, by its key alone. */
import { describe, expect, it } from 'vitest';
import { ownerOfStill } from '../draft-pictures';

const ID = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const OTHER = '1b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const SIZED = '1600x900-0a1b2c3d';

describe('ownerOfStill', () => {
  it.each([
    [`courses/${ID}/cover/${SIZED}`, 'course_cover', 'course'],
    // From before each upload had a folder of its own.
    [`courses/${ID}/cover`, 'course_cover', 'course'],
    [`courses/${ID}/hero/${SIZED}`, 'course_hero', 'course'],
    [`courses/${ID}/guide/${SIZED}`, 'course_guide', 'course'],
    [`course-stages/${ID}/picture/${SIZED}`, 'stage_picture', 'course_stage'],
  ])('knows %s', (key, imageType, entityType) => {
    expect(ownerOfStill(key)).toEqual({ imageType, entityType, entityId: ID });
  });

  it.each([
    `courses/${ID}/cover/../../${OTHER}/cover/${SIZED}`,
    `courses/${ID}/cover/./${SIZED}`,
    `courses/${ID}/cover/${SIZED}/..`,
    `courses/${ID}/cover/${SIZED}/lg.webp`,
    `courses/${ID}/cover/${SIZED}?`,
    `courses/${ID}/cover/${SIZED}\n`,
    `courses/${ID}/cover/`,
    `courses/${ID}/coverage`,
    `/courses/${ID}/cover/${SIZED}`,
    `course-stages/${ID}/cover/${SIZED}`,
    `courses/../cover/${SIZED}`,
    `${ID}/media-thumbnails/one`,
    '',
  ])('knows nothing of %j', (key) => {
    expect(ownerOfStill(key)).toBeNull();
  });
});
