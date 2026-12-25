// Pinned (scroll-locked) storytelling only runs when the viewport is wide AND
// tall enough to show the whole scene. Shorter laptop windows get the normal
// stacked layout so nothing is cut off. Keep in sync with `@custom-variant pin`
// in src/index.css.
export const PIN_QUERY = '(min-width: 1024px) and (min-height: 760px)';
export const NO_PIN_QUERY = '(max-width: 1023px), (max-height: 759px)';
