/* The few signs Corkboard needs, drawn as heavy as its type. Corkboard.icon('next') returns the <svg>; it is loaded before
   the games so their templates can use it. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const PATHS = {prev: 'm15.5 4-8 8 8 8', next: 'm8.5 4 8 8-8 8', down: 'm4 8.5 8 8 8-8', close: 'm5 5 14 14M19 5 5 19'};
site.icon = name => PATHS[name] ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${PATHS[name]}"/></svg>` : '';
})();
