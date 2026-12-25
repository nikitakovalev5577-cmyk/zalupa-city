/* Zalupa City — save data backend.
 *
 * The game only calls GameStorage.load() and GameStorage.save(data).
 * Today the active backend is localStorage.
 * To connect Supabase later, write a backend with the same two async methods
 * (for example load() -> row from table "cities", save(data) -> upsert)
 * and call GameStorage.setBackend(supabaseBackend).
 */
'use strict';

window.GameStorage = (function () {
  const LocalBackend = {
    async load() {
      try {
        const raw = window.localStorage.getItem(CONFIG.saveKey);
        return raw ? JSON.parse(raw) : null;
      } catch (err) {
        console.warn('Zalupa City: cannot read local save', err);
        return null;
      }
    },

    async save(data) {
      try {
        window.localStorage.setItem(CONFIG.saveKey, JSON.stringify(data));
        return true;
      } catch (err) {
        console.warn('Zalupa City: cannot write local save', err);
        return false;
      }
    },
  };

  let activeBackend = LocalBackend;

  return {
    load() {
      return activeBackend.load();
    },
    save(data) {
      return activeBackend.save(data);
    },
    setBackend(backend) {
      if (backend && typeof backend.load === 'function' && typeof backend.save === 'function') {
        activeBackend = backend;
      }
    },
  };
})();
