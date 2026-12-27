/**
 * The words for the sales pages: what each is called, and what it asks. Typed
 * by the list of pages, so a page or a question without words doesn't compile.
 */
import {
  type PORTAL_PAGES,
  type PortalPageCard,
  type PortalPageField,
  TODAY_PAGE,
} from '@codex/validation/pure';
import { joinNames } from '$lib/components/studio/plan-picker/select-from-tier';
import * as m from '$paraglide/messages';
import type { misfitOf } from './page-cards';

type Card = (typeof PORTAL_PAGES)[number];
type KeyOf<Id extends Card['id']> = Extract<
  Card,
  { id: Id }
>['questions'][number]['key'];

export interface AskWords {
  label: () => string;
  /** What stands in the box while it is empty. */
  ask?: () => string;
  options?: Record<string, () => string>;
}
interface PageWords {
  name: () => string;
  line: () => string;
}

const WORLDS = {
  mist: m.studio_world_mist,
  depths: m.studio_world_depths,
  water: m.studio_world_water,
  night: m.studio_world_night,
};

const PAGES: Record<Card['id'], PageWords> = {
  through: {
    name: m.studio_sales_page_through,
    line: m.studio_sales_page_through_line,
  },
  gathering: {
    name: m.studio_sales_page_gathering,
    line: m.studio_sales_page_gathering_line,
  },
  light: {
    name: m.studio_sales_page_light,
    line: m.studio_sales_page_light_line,
  },
  touch: {
    name: m.studio_sales_page_touch,
    line: m.studio_sales_page_touch_line,
  },
  around: {
    name: m.studio_sales_page_around,
    line: m.studio_sales_page_around_line,
  },
  [TODAY_PAGE]: {
    name: m.portal_maker_page_today,
    line: m.portal_maker_page_today_line,
  },
};

const ASKS: {
  [Id in Card['id'] as KeyOf<Id> extends never ? never : Id]: Record<
    KeyOf<Id>,
    AskWords
  >;
} = {
  through: {
    world: {
      label: m.portal_maker_page_ask_inside,
      options: {
        water: m.portal_maker_page_inside_water,
        mist: m.portal_maker_page_inside_mist,
        depths: m.portal_maker_page_inside_depths,
        night: m.portal_maker_page_inside_night,
      },
    },
  },
  [TODAY_PAGE]: {
    over: {
      label: m.portal_maker_page_ask_over,
      ask: m.portal_maker_page_ask_over_ask,
    },
    signs: {
      label: m.portal_maker_page_ask_signs,
      ask: m.portal_maker_page_ask_signs_ask,
    },
    turn: { label: m.portal_maker_page_part_turn },
    nowTitle: {
      label: m.portal_maker_page_ask_now,
      ask: m.portal_maker_page_ask_now_ask,
    },
    before: {
      label: m.portal_maker_page_ask_before,
      ask: m.portal_maker_page_ask_before_ask,
    },
    afterTitle: {
      label: m.portal_maker_page_ask_later,
      ask: m.portal_maker_page_ask_later_ask,
    },
    feel: { label: m.portal_maker_page_part_feel },
    feels: { label: m.portal_maker_page_ask_feels },
    reelOn: { label: m.portal_maker_page_part_reel },
    reel: { label: m.portal_maker_page_ask_reel },
    story: {
      label: m.portal_maker_page_ask_story,
      ask: m.portal_maker_page_ask_story_ask,
    },
    credentials: {
      label: m.portal_maker_page_ask_credentials,
      ask: m.portal_maker_page_ask_credentials_ask,
    },
    priceTitle: { label: m.portal_maker_page_ask_price_title },
    priceText: { label: m.portal_maker_page_ask_price_text },
    world: {
      label: m.portal_maker_page_ask_world,
      options: { '': m.portal_maker_page_world_none, ...WORLDS },
    },
    lettered: { label: m.portal_maker_page_ask_lettered },
  },
};

export const wordsOf = ({ id }: PortalPageCard): PageWords =>
  PAGES[id as Card['id']];

export const askOf = ({ id }: PortalPageCard, key: string): AskWords =>
  (ASKS as Record<string, Record<string, AskWords>>)[id][key];

/** It finishes "Doesn’t show …". */
const SAY: Record<PortalPageField, () => string> = {
  line: m.portal_maker_page_say_line,
  cover: m.portal_maker_page_say_cover,
  film: m.portal_maker_page_say_film,
  forYou: m.portal_maker_page_say_for_you,
  after: m.portal_maker_page_say_after,
  needs: m.portal_maker_page_say_needs,
  guide: m.portal_maker_page_say_guide,
  guidePicture: m.portal_maker_page_say_guide_picture,
  voices: m.portal_maker_page_say_voices,
  faq: m.portal_maker_page_say_faq,
  stageAbout: m.portal_maker_page_say_stage_about,
  stagePicture: m.portal_maker_page_say_stage_picture,
};

/** "the film, the questions or what people said". */
const said = (fields: readonly PortalPageField[]): string =>
  joinNames(
    fields.map((field) => SAY[field]()),
    'or'
  );

/** What this page leaves out of what is filled in; '' when it is nothing. */
export const leftOutWords = (fields: readonly PortalPageField[]): string =>
  fields.length ? m.portal_maker_page_leaves_out({ what: said(fields) }) : '';

/** Of all the pages there are to choose between. */
export const noneShowsWords = (fields: readonly PortalPageField[]): string =>
  m.portal_maker_page_none_shows({ what: said(fields) });

/** The same of the stages' own words and pictures, on the path. */
export function unshownOnPath(fields: readonly PortalPageField[]): string {
  const own = fields.filter((field) => /^stage/.test(field));
  return own.length ? m.portal_maker_path_unshown({ what: said(own) }) : '';
}

export const misfitWords = (misfit: ReturnType<typeof misfitOf>): string =>
  misfit ? m.portal_maker_page_misfit(misfit) : '';
