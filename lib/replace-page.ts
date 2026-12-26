/**
 * Opens `url` with a full page load, in place of the current history entry.
 * That throws away everything the browser still holds of the app: React and the
 * pages Next keeps hidden (<Activity>), the Redux store and the query cache.
 * Back does not return to the page that was left either.
 *
 * A module of its own because jsdom's `location.replace` cannot be mocked:
 * component tests mock this file instead.
 */
export function replacePage(url: string) {
  window.location.replace(url);
}
