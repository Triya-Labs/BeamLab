export let rows = null;

let loading = null;

export const catalogue = () =>
  rows
    ? Promise.resolve(rows)
    : loading ||
      (loading = fetch(`${import.meta.env.BASE_URL}data/sections.json`)
        .then((r) => {
          if (!r.ok) {
            throw new Error(`Catalogue: ${r.status}`);
          }
          return r.json();
        })
        .then((j) => (rows = j))
        .catch((e) => {
          loading = null;
          throw e;
        }));
