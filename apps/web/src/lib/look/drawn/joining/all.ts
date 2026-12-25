/** All that signing in and joining need, behind one door (`../../joining`). */
import { sheetIsHere } from '../../sheet-is-here';
import { FONTS } from '../fonts';
import own from '../styles/joining.css?url';
import visit from '../styles/visit.css?url';
import Check from './Check.svelte';
import Forgotten from './Forgotten.svelte';
import Fresh from './Fresh.svelte';
import Join from './Join.svelte';
import Shell from './Shell.svelte';
import SignIn from './SignIn.svelte';

export async function joining() {
  return {
    fonts: FONTS,
    sheets: await Promise.all([visit, own].map(sheetIsHere)),
    Shell,
    SignIn,
    Join,
    Forgotten,
    Fresh,
    Check,
  };
}
