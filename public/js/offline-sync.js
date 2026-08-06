// QuickBill POS - Client-Side IndexedDB Offline Billing & Auto-Sync Engine (Pure Client-Side - No AI/LLM)

class QuickBillOfflineStore {
  constructor() {
    this.dbName = 'QuickBillPOS_DB';
    this.dbVersion = 1;
    this.db = null;
    this.isOnline = navigator.onLine;
    this.lastSyncTime = localStorage.getItem('qb_last_sync_time') || 'Never';
    this.initDB();
    this.initListeners();
  }

  async initDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('pending_sales')) {
          const store = db.createObjectStore('pending_sales', { keyPath: 'id', autoIncrement: true });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        this.updateOfflineUIBadge();
        if (this.isOnline) {
          this.syncPendingSales();
        }
        resolve(this.db);
      };

      request.onerror = (event) => {
        console.warn('[IndexedDB Init Warning]:', event.target.error);
        resolve(null);
      };
    });
  }

  initListeners() {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.updateOfflineUIBadge();
      this.syncPendingSales();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.updateOfflineUIBadge();
    });
  }

  async saveOfflineSale(saleData) {
    if (!this.db) await this.initDB();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['pending_sales'], 'readwrite');
      const store = transaction.objectStore('pending_sales');
      const payload = {
        ...saleData,
        createdAt: new Date().toISOString(),
        offlineSynced: false
      };
      const request = store.add(payload);

      request.onsuccess = () => {
        this.updateOfflineUIBadge();
        resolve(true);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  async getPendingSales() {
    if (!this.db) await this.initDB();
    return new Promise((resolve) => {
      if (!this.db) return resolve([]);
      const transaction = this.db.transaction(['pending_sales'], 'readonly');
      const store = transaction.objectStore('pending_sales');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => resolve([]);
    });
  }

  async syncPendingSales() {
    const pending = await this.getPendingSales();
    if (pending.length === 0) {
      this.updateOfflineUIBadge();
      return;
    }

    console.log(`[Offline Sync]: Reconnected online. Syncing ${pending.length} pending offline transactions...`);

    let syncedCount = 0;
    for (const sale of pending) {
      try {
        await window.API.createSale(sale);
        await this.deletePendingSale(sale.id);
        syncedCount++;
      } catch (err) {
        console.warn(`[Offline Sync Failed for Sale ${sale.id}]:`, err.message);
      }
    }

    if (syncedCount > 0) {
      this.lastSyncTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      localStorage.setItem('qb_last_sync_time', this.lastSyncTime);
      if (window.POS_APP && window.POS_APP.showToast) {
        window.POS_APP.showToast(`⚡ Automatically synced ${syncedCount} offline invoice(s) to server database!`);
        window.POS_APP.refreshDashboard();
      }
    }
    this.updateOfflineUIBadge();
  }

  async deletePendingSale(id) {
    if (!this.db) return;
    return new Promise((resolve) => {
      const transaction = this.db.transaction(['pending_sales'], 'readwrite');
      const store = transaction.objectStore('pending_sales');
      store.delete(id);
      transaction.oncomplete = () => resolve(true);
    });
  }

  async updateOfflineUIBadge() {
    const badge = document.getElementById('offline-sync-badge');
    const pendingList = await this.getPendingSales();
    const pendingCount = pendingList.length;

    if (!badge) return;

    if (this.isOnline) {
      if (pendingCount > 0) {
        badge.style.background = '#FFFBEB';
        badge.style.borderColor = '#F59E0B';
        badge.style.color = '#D97706';
        badge.innerHTML = `🔄 <span>Syncing... (${pendingCount} Pending)</span>`;
      } else {
        badge.style.background = '#F0FDF4';
        badge.style.borderColor = 'rgba(22, 163, 74, 0.3)';
        badge.style.color = '#16A34A';
        badge.innerHTML = `🟢 <span>Online • Sync OK (${this.lastSyncTime})</span>`;
      }
    } else {
      badge.style.background = '#FEF2F2';
      badge.style.borderColor = 'rgba(220, 38, 38, 0.3)';
      badge.style.color = '#DC2626';
      badge.innerHTML = `🔴 <span>Offline Mode (${pendingCount} Pending)</span>`;
    }
  }
}

window.QuickBillOfflineStore = new QuickBillOfflineStore();
