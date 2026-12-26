/**
 * A panel stands over what plays: a sheet, a menu, a choice. Not one that is
 * kept in the page unseen (Search's screen is), and not the sheet a piece is
 * open in on a phone, which it stands in itself.
 */
export const isUnder = (stage: Element | null): boolean =>
  [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(
    (panel) => !panel.closest('[hidden]') && !panel.contains(stage)
  );
