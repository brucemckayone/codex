<script lang="ts">
  import Carousel from '../Carousel.svelte';
</script>

<Carousel items={['a', 'b', 'c']} title="A row">
  {#snippet renderItem(item: string)}<span>{item}</span>{/snippet}
</Carousel>
