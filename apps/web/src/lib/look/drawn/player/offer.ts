/**
 * Something was taken away: it is said, with one press to have it back. One
 * at a time. It stays until it is closed, so nobody has to hurry to it.
 */
import { toast } from '$lib/components/ui/Toast';

let shown: string | null = null;

export function offer(said: string, back: string, onPress: () => void): void {
  unoffer();
  shown = toast.add({
    variant: 'neutral',
    title: said,
    action: { label: back, onPress },
  }).id;
}

export function unoffer(): void {
  if (shown) toast.dismiss(shown);
  shown = null;
}
