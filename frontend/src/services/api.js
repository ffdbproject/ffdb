// ============================================================
// FFDB - Flora and Fauna Database of Bangladesh
// API Service Layer — Centralized HTTP client for the Express backend
// ============================================================

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const ASSET_BASE = import.meta.env.VITE_ASSET_URL || '';

export function resolveAssetUrl(path, name) {
  if (!path) return '';
  if (path.startsWith('data:') || path.startsWith('blob:')) return path;

  if (path.startsWith('http://') || path.startsWith('https://')) {
    const proxyBase = API_BASE.replace(/\/$/, '');

    // If a name is provided, sanitize and include it as a path segment so
    // browsers use it as the default filename when saving images.
    if (name && name.trim()) {
      const safe = String(name).trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);

      // Try to preserve extension from the original URL path when possible
      let ext = '';
      try {
        const parsed = new URL(path);
        const match = parsed.pathname.match(/\.(jpg|jpeg|png|webp|gif|svg|avif)$/i);
        if (match) ext = `.${match[1].toLowerCase()}`;
      } catch { /* ignore parsing errors */ }

      const fileSegment = encodeURIComponent(`${safe}${ext}`);
      return `${proxyBase}/image-proxy/${fileSegment}?url=${encodeURIComponent(path)}`;
    }

    // Fallback: no name provided — use query param as before
    let proxyUrl = `${proxyBase}/image-proxy?url=${encodeURIComponent(path)}`;
    return proxyUrl;
  }

  return `${ASSET_BASE}${path}`;
}

/**
 * Generic fetch wrapper with error handling.
 */
async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const silentError = options.silentError || false; // Don't log error if true
  
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include', // Important for sending/receiving HttpOnly cookies
    ...options,
  };

  // If we are uploading a file (FormData), we should not set Content-Type to application/json
  if (options.body instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  try {
    const response = await fetch(url, config);
    const rawText = await response.text();
    let data = {};
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { message: response.ok ? 'Invalid JSON response from server' : `HTTP ${response.status}` };
      }
    }

    if (!response.ok) {
      throw new Error(data.message || `HTTP ${response.status}`);
    }

    if (!rawText) {
      throw new Error(`Empty response from server (HTTP ${response.status})`);
    }

    return data;
  } catch (err) {
    if (!silentError) {
      console.error(`[API] ${options.method || 'GET'} ${endpoint} failed:`, err.message);
    }
    throw err;
  }
}

// ============================================================
// AUTH API
// ============================================================

export const authAPI = {
  login(apiKey) {
    return request('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ apiKey }),
    });
  },
  logout() {
    return request('/admin/logout', { method: 'POST' });
  },
  checkAuth() {
    // Silent error: 401 is expected for non-authenticated users
    return request('/admin/me', { silentError: true });
  },
};

// ============================================================
// SPECIES API
// ============================================================

export const speciesAPI = {
  /**
   * Get paginated species list.
   * @param {Object} params - { page, limit, category, status, origin }
   */
  getAll(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/species?${query}`);
  },

  /**
   * Get a single species by ID with full details.
   */
  getById(id) {
    return request(`/species/${id}`);
  },

  /**
   * Preview an unpublished draft or pending species (admin/contributor only).
   */
  getPreview(id) {
    return request(`/species/preview/${id}`);
  },

  /**
   * Create a new species record.
   */
  create(speciesData) {
    return request('/species', {
      method: 'POST',
      body: JSON.stringify(speciesData),
    });
  },

  /**
   * Public contribution endpoint (always stored as draft).
   */
  contribute(speciesData) {
    return request('/species/contribute', {
      method: 'POST',
      body: JSON.stringify(speciesData),
      skipAuth: true,
    });
  },

  /**
   * Update an existing species.
   */
  update(id, speciesData) {
    return request(`/species/${id}`, {
      method: 'PUT',
      body: JSON.stringify(speciesData),
    });
  },

  /**
   * Delete a species.
   */
  delete(id) {
    return request(`/species/${id}/delete`, {
      method: 'POST',
    });
  },

  /**
   * Upload image for a species
   */
  uploadImage(id, file, isPrimary = false, imageCredit = '', sex = '') {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('is_primary', isPrimary);
    if (imageCredit && imageCredit.trim()) {
      formData.append('image_credit', imageCredit.trim());
    }
    if (sex && sex.trim()) {
      formData.append('sex', sex.trim());
    }

    return request(`/species/${id}/upload`, {
      method: 'POST',
      body: formData,
    });
  },

  /**
   * Check if a scientific name already exists
   */
  checkName(scientific_name) {
    return request(`/species/check-name?scientific_name=${encodeURIComponent(scientific_name)}`, {
      skipAuth: true,
      silentError: true,
    });
  },

  /**
   * Get dashboard statistics.
   * @param {Object} params - Optional { scope: 'admin' | 'published' }
   */
  getStats(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/species/stats/overview${query ? `?${query}` : ''}`);
  },
  /**
   * Trigger backend enrichment for a species (admin only).
   */
  enrich(id) {
    return request(`/admin/enrich/${id}`, { method: 'POST' });
  },
  previewEnrich(id) {
    return request(`/admin/enrich-preview/${id}`);
  },
};

// ============================================================
// SEARCH API
// ============================================================

export const searchAPI = {
  /**
   * Omni-search across all name fields.
   * @param {string} q - Search query
   * @param {Object} params - { page, limit, category }
   */
  search(q, params = {}) {
    const query = new URLSearchParams({ q, ...params }).toString();
    return request(`/search?${query}`, { credentials: 'omit' });
  },

  /**
   * Autocomplete suggestions for search bar.
   */
  suggest(q) {
    return request(`/search/suggest?q=${encodeURIComponent(q)}`, { credentials: 'omit' });
  },
};

// ============================================================
// GBIF API (Admin)
// ============================================================

export const gbifAPI = {
  /**
   * Search GBIF species database.
   */
  search(q, limit = 10) {
    return request(`/admin/gbif/search?q=${encodeURIComponent(q)}&limit=${limit}`);
  },

  /**
   * Get detailed species data from GBIF by key.
   */
  getSpecies(gbifKey) {
    return request(`/admin/gbif/species/${gbifKey}`);
  },
};

// ============================================================
// TEAM API
// ============================================================

export const teamAPI = {
  getPublic() {
    return request('/team', { credentials: 'omit' });
  },
  getAdmin() {
    return request('/admin/team');
  },
  create(payload) {
    return request('/admin/team', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  update(id, payload) {
    return request(`/admin/team/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  delete(id) {
    return request(`/admin/team/${id}/delete`, {
      method: 'POST',
    });
  },
};

export const noticeAPI = {
  getActive() {
    return request('/notice', { credentials: 'omit' });
  },
  getAdmin() {
    return request('/admin/notice');
  },
  update(payload) {
    return request('/admin/notice', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};

// ============================================================
// DATABASE API (Admin)
// ============================================================

export const databaseAPI = {
  // Export as JSON by default. For CSV/XLSX use downloadExport(format)
  export() {
    return request('/admin/database/export');
  },
  async downloadExport(format = 'json') {
    const url = `${API_BASE}/admin/database/export?format=${encodeURIComponent(format)}`;
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) {
      let txt = await res.text();
      throw new Error(`Export failed: ${res.status} ${txt}`);
    }
    const blob = await res.blob();
    return blob;
  },
  import(data) {
    // If data is FormData (file upload), send directly
    if (data instanceof FormData) {
      return request('/admin/database/import', {
        method: 'POST',
        body: data,
      });
    }

    return request('/admin/database/import', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};

// ============================================================
// TAXONOMY AUDIT API (Admin)
// ============================================================

export const taxonomyAPI = {
  listAlerts(status = 'pending', limit = 100) {
    return request(`/admin/taxonomy-alerts?status=${encodeURIComponent(status)}&limit=${encodeURIComponent(limit)}`);
  },
  runAudit(payload = { limit: 50, force: false }) {
    return request('/admin/taxonomy-audit/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  approveAlert(id) {
    return request(`/admin/taxonomy-alerts/${id}/approve`, {
      method: 'POST',
    });
  },
  dismissAlert(id) {
    return request(`/admin/taxonomy-alerts/${id}/dismiss`, {
      method: 'POST',
    });
  },
};
