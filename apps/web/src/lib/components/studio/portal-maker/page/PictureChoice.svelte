<!--
  @component PictureChoice

  One of a few to choose between, by its picture: the picture is what is
  pressed, and what says which is chosen. Its words stand under it.

  @prop name      The group it is one of
  @prop value     What choosing it means
  @prop checked   Whether it is the chosen one
  @prop picture   A still shipped with the app: its address and its true size
  @prop onchoose  It was chosen
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    name: string;
    value: string;
    checked: boolean;
    picture: { src: string; width: number; height: number };
    onchoose: () => void;
    children: Snippet;
  }
  const { name, value, checked, picture, onchoose, children }: Props = $props();
</script>

<label>
  <input type="radio" {name} {value} {checked} onchange={onchoose} />
  <img src={picture.src} width={picture.width} height={picture.height} alt="" loading="lazy" />
  {@render children()}
</label>

<style>
  label {
    position: relative;
    display: grid;
    align-content: start;
    gap: var(--space-1);
    min-width: 0;
    color: var(--color-text);
    cursor: pointer;
  }

  input {
    position: absolute;
    opacity: 0;
  }

  img {
    display: block;
    width: 100%;
    height: auto;
    margin-bottom: var(--space-1);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
  }

  input:checked + img {
    outline: var(--border-width-thick) solid var(--color-interactive);
    outline-offset: var(--space-0-5);
  }

  input:focus-visible + img {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-1);
  }
</style>
