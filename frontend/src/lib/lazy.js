import { lazy } from "react";

const RELOADED = "loony-chunk-reload";

// React.lazy for a part of the app that downloads when first shown. After a
// new build is deployed, a page still open from the old one asks for chunk
// files that no longer exist: then the page reloads once (to get the new
// build) instead of going blank. A second failure in a row is shown as an
// error, so a real outage can't loop.
export function lazyPart(load) {
  return lazy(() =>
    load().then(
      (module) => {
        sessionStorage.removeItem(RELOADED);
        return module;
      },
      (error) => {
        if (!sessionStorage.getItem(RELOADED)) {
          sessionStorage.setItem(RELOADED, "1");
          window.location.reload();
          return new Promise(() => {}); // the reload takes over
        }
        throw error;
      },
    ),
  );
}
