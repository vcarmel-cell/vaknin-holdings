/* Footer year. */
(function () {
  "use strict";
  var y = document.querySelector("[data-year]");
  if (y) y.textContent = String(new Date().getFullYear());
})();
