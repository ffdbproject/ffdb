// ============================================================
// FFDB - Flora and Fauna Database of Bangladesh
// Admin Dashboard
//
// Full admin UI with:
//   - Stats overview (total, flora/fauna, status breakdown)
//   - Species management table with status filters + workflow actions
//   - GBIF data sourcing (search -> preview -> import as draft)
//   - Species create/edit form (all fields + taxonomy)
//   - Draft -> Pending Review -> Published workflow
//   - Team management
//   - User reports management
// ============================================================

import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { speciesAPI, gbifAPI, authAPI, teamAPI, noticeAPI } from '../services/api';
import SafeImage from '../components/SafeImage';
import RichTextEditor from '../components/RichTextEditor';
import LoadingSpinner from './_SharedLoading';
import AdminHeader from '../components/AdminHeader';
import { preloadRoute } from '../utils/routePreload';
import { normalizeImageSex } from '../utils/imageSex';

// ---- Status workflow helpers ----
const STATUS_FLOW = {
  draft: { next: 'pending_review', label: 'Submit for Review' },
  pending_review: { next: 'published', label: 'Approve and Publish' },
  published: { next: null, label: 'Published' },
};
const STATUS_LABELS = {
  draft: 'Draft',
  pending_review: 'Pending Review',
  published: 'Published',
};
const STATUS_COLORS = {
  draft: '#6c757d',
  pending_review: '#f9a825',
  published: '#2d8a4e',
};

// ---- Empty form template ----
const EMPTY_FORM = {
  scientific_name: '',
  english_name: '',
  bengali_name: '',
  category: 'flora',
  origin: 'native',
  description: '',
  habitat: '',
  conservation_status: '',
  conservation_status_year: '',
  bd_conservation_status: '',
  bd_conservation_status_year: '',
  residency_status: 'resident',
  references: '',
  external_links: {},
  location_coordinates: [],
  featured_image_url: '',
  featured_image_credit: '',
  featured_image_sex: '',
  additional_image_urls: '',
  additional_image_credits: '',
  additional_image_sexes: '',
  video_url: '',
  audio_url: '',
  audio_credit: '',
  status: 'published',
  taxonomy: { kingdom: '', phylum: '', class: '', order: '', family: '', genus: '', taxonomic_authority: '', authority_year: '' },
};

// ============================================================
//  MAIN ADMIN PAGE
// ============================================================
export default function AdminPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState('dashboard');

  // Admin Auth Config
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);
  const [userLabel, setUserLabel] = useState(null);

  // Read tab from URL on mount
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    authAPI.checkAuth()
      .then((data) => {
        setIsAuthenticated(true);
        setUserRole(data.user?.role || 'admin');
        setUserLabel(data.user?.label || null);
        localStorage.setItem('ffdb_admin_authenticated', '1');
      })
      .catch(() => {
        setIsAuthenticated(false);
        setUserRole(null);
        setUserLabel(null);
        localStorage.removeItem('ffdb_admin_authenticated');
      })
      .finally(() => setAuthLoading(false));
  }, []);

  const handleLogout = async () => {
    try {
      await authAPI.logout();
      localStorage.removeItem('ffdb_admin_authenticated');
      setIsAuthenticated(false);
    } catch (err) {
      alert('Logout failed');
    }
  };

  if (authLoading) {
    return <div style={{ padding: '100px', textAlign: 'center' }}>Loading...</div>;
  }

  const isAdmin = userRole === 'admin';

  // Redirect unauthenticated users to the dedicated login page
  if (!isAuthenticated) {
    navigate('/admin/login', { replace: true });
    return null;
  }

  return (
    <div className="page-enter admin-shell" id="admin-page">
      <Helmet>
        <title>Admin Dashboard - FFDB</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta property="og:site_name" content="FFDB" />
      </Helmet>

      <AdminHeader
        userRole={userRole}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={handleLogout}
      />

      {/* ---- Tab Content ---- */}
      <div className="container" style={{ paddingTop: '32px', paddingBottom: '80px' }}>
        {activeTab === 'dashboard' && <DashboardTab userRole={userRole} />}
        {activeTab === 'species'   && <SpeciesManagerTab userRole={userRole} />}
        {activeTab === 'reports'   && <ReportsManagerTab />}
        {activeTab === 'team'      && <TeamManagerTab />}
        {activeTab === 'notice'    && <NoticeManagerTab />}
        {activeTab === 'gbif'      && <GBIFImportTab />}
      </div>
    </div>
  );
}

// ============================================================
//  DASHBOARD TAB — Stats overview
// ============================================================
function DashboardTab({ userRole = 'admin' }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const isContributor = userRole === 'contributor';

  useEffect(() => {
    speciesAPI.getStats({ scope: 'admin' })
      .then((res) => setStats(res.data))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  const cards = stats ? (isContributor ? [
    { label: 'My Total Submitted', value: stats.total, color: 'var(--accent-primary)' },
    { label: 'My Published', value: stats.published_count, color: '#2d8a4e' },
    { label: 'Pending Review', value: stats.pending_count, color: '#f9a825' },
    { label: 'My Drafts', value: stats.draft_count, color: '#6c757d' },
    { label: 'My Flora', value: stats.flora_count, color: 'var(--flora-color)' },
    { label: 'My Fauna', value: stats.fauna_count, color: 'var(--fauna-color)' },
  ] : [
    { label: 'Total Species', value: stats.total, color: 'var(--accent-primary)' },
    { label: 'Flora', value: stats.flora_count, color: 'var(--flora-color)' },
    { label: 'Fauna', value: stats.fauna_count, color: 'var(--fauna-color)' },
    { label: 'Published', value: stats.published_count, color: '#2d8a4e' },
    { label: 'Pending Review', value: stats.pending_count, color: '#f9a825' },
    { label: 'Drafts', value: stats.draft_count, color: '#6c757d' },
  ]) : [];

  const siteTotals = stats && isContributor ? [
    { label: 'Total Published in FFDB', value: stats.site_published_count ?? 0, color: 'var(--accent-primary)' },
    { label: 'Published Flora', value: stats.site_flora_count ?? 0, color: 'var(--flora-color)' },
    { label: 'Published Fauna', value: stats.site_fauna_count ?? 0, color: 'var(--fauna-color)' },
  ] : [];

  return (
    <div>
      <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '6px' }}>
        {isContributor ? 'Contributor Dashboard' : 'Dashboard Overview'}
      </h2>
      <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '28px' }}>
        {isContributor
          ? 'Track your submitted species, publication status, and overall database totals'
          : 'Flora and Fauna Database of Bangladesh — Admin Panel'}
      </p>

      {!stats ? (
        <div className="empty-state">
          <div className="empty-state-icon">Error</div>
          <h3>Could not load statistics</h3>
          <p>Make sure the backend API is running.</p>
        </div>
      ) : (
        <>
          <div className="stats-grid">
            {cards.map((c) => (
              <div className="stat-card" key={c.label} style={{ borderTop: `3px solid ${c.color}` }}>
                <h3>{c.label}</h3>
                <div className="value" style={{ color: c.color }}>{c.value}</div>
              </div>
            ))}
          </div>

          {isContributor && siteTotals.length > 0 && (
            <div style={{ marginTop: '24px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px', color: 'var(--text-secondary)' }}>
                Overall Database Totals (Published)
              </h3>
              <div className="stats-grid">
                {siteTotals.map((c) => (
                  <div className="stat-card" key={c.label} style={{ borderTop: `3px solid ${c.color}` }}>
                    <h3>{c.label}</h3>
                    <div className="value" style={{ color: c.color }}>{c.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Quick-start info */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius)',
        padding: '28px',
        marginTop: '12px',
      }}>
        <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '14px' }}>Workflow Guide</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
          {(isContributor ? [
            { step: '1', title: 'Add New Species', desc: 'Create a draft entry with scientific name, taxonomy, and photos.' },
            { step: '2', title: 'Enrich & Verify', desc: 'Use Auto-Enrich and add Bangla names, habitat, and coordinates.' },
            { step: '3', title: 'Submit for Review', desc: 'Send your draft to admins for verification and publishing.' },
          ] : [
            { step: '1', title: 'Add New Species', desc: 'Create a draft entry with scientific name, taxonomy, and photos.' },
            { step: '2', title: 'Edit & Enrich', desc: 'Add Bangla names, habitat info, and local coordinates.' },
            { step: '3', title: 'Review & Publish', desc: 'Submit for review, then approve to publish live.' },
          ]).map((s) => (
            <div key={s.step} style={{
              padding: '20px',
              background: 'var(--bg-primary)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-color)',
            }}>
              <div style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                background: 'var(--accent-gradient)',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '13px',
                marginBottom: '10px',
              }}>{s.step}</div>
              <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '4px' }}>{s.title}</div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5 }}>{s.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================
//  SPECIES MANAGER TAB — Table + Create/Edit
// ============================================================
function SpeciesManagerTab({ userRole = 'admin' }) {
  const isAdmin = userRole === 'admin';
  const navigate = useNavigate();
  const [species, setSpecies] = useState([]);
  const [pagination, setPagination] = useState({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);

  // Modal state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [pendingImages, setPendingImages] = useState({ featured: null, additional: [] });
  const [dbImagesBackup, setDbImagesBackup] = useState([]);

  // Toast state
  const [toast, setToast] = useState(null);
  const [enrichingId, setEnrichingId] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Fetch species list
  const fetchSpecies = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15, admin_view: true };
      if (statusFilter)   params.status = statusFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (searchTerm.trim()) params.search = searchTerm.trim();
      const res = await speciesAPI.getAll(params);
      const rows = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
      setSpecies(rows);
      setPagination(res.pagination || res.data?.pagination || {});
    } catch {
      showToast('Failed to load species', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, categoryFilter, searchTerm]);

  useEffect(() => { fetchSpecies(); }, [fetchSpecies]);

  // ---- Status workflow action ----
  const advanceStatus = async (id, currentStatus) => {
    const flow = STATUS_FLOW[currentStatus];
    if (!flow?.next) return;
    try {
      await speciesAPI.update(id, { status: flow.next });
      showToast(`Status updated to "${STATUS_LABELS[flow.next]}"`);
      fetchSpecies();
    } catch {
      showToast('Failed to update status', 'error');
    }
  };

  // ---- Revert to draft ----
  const revertToDraft = async (id) => {
    try {
      await speciesAPI.update(id, { status: 'draft' });
      showToast('Reverted to Draft');
      fetchSpecies();
    } catch {
      showToast('Failed to revert status', 'error');
    }
  };

  // ---- Delete ----
  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try {
      await speciesAPI.delete(id);
      showToast(`"${name}" deleted`);
      fetchSpecies();
    } catch {
      showToast('Failed to delete', 'error');
    }
  };

  // ---- Open create form ----
  const openCreate = () => {
    setEditingId(null);
    setFormData({ ...EMPTY_FORM, taxonomy: { ...EMPTY_FORM.taxonomy } });
    setDbImagesBackup([]);
    setPendingImages({ featured: null, additional: [] });
    setShowForm(true);
  };

  // ---- Open edit form ----
  const openEdit = async (id) => {
    try {
      const res = await speciesAPI.getPreview(id);
      const s = res.data;
      const featuredImage = (s.images || []).find((img) => img.is_primary);
      const additionalImages = (s.images || []).filter((img) => !img.is_primary);
      setFormData({
        scientific_name: s.scientific_name || '',
        english_name: s.english_name || '',
        bengali_name: s.bengali_name || '',
        category: s.category || 'flora',
        origin: s.origin || 'native',
        description: s.description || '',
        habitat: s.habitat || null,
        conservation_status: s.conservation_status || '',
        conservation_status_year: s.conservation_status_year || '',
        bd_conservation_status: s.bd_conservation_status || '',
        bd_conservation_status_year: s.bd_conservation_status_year || '',
        residency_status: s.residency_status || 'resident',
        references: s.references || '',
        external_links: s.external_links || {},
        location_coordinates: s.location_coordinates || [],
        featured_image_url: featuredImage?.image_url || '',
        featured_image_credit: featuredImage?.image_credit || '',
        featured_image_sex: featuredImage?.sex || '',
        additional_image_urls: additionalImages.map((img) => img.image_url).join('\n'),
        additional_image_credits: additionalImages.map((img) => img.image_credit || '').join('\n'),
        additional_image_sexes: additionalImages.map((img) => img.sex || '').join('\n'),
        video_url: s.video_url || '',
        audio_url: s.audio_url || '',
        audio_credit: s.audio_credit || '',
        status: s.status || 'draft',
        taxonomy: {
          kingdom: s.taxonomy?.kingdom || '',
          phylum: s.taxonomy?.phylum || '',
          class: s.taxonomy?.class || '',
          order: s.taxonomy?.order || '',
          family: s.taxonomy?.family || '',
          genus: s.taxonomy?.genus || '',
          taxonomic_authority: s.taxonomy?.taxonomic_authority || '',
          authority_year: s.taxonomy?.authority_year || '',
        },
      });
      setEditingId(id);
      setDbImagesBackup(s.images || []);
      setPendingImages({ featured: null, additional: [] });
      setShowForm(true);
    } catch {
      showToast('Failed to load species data', 'error');
    }
  };

  // ---- Save (create or update) ----
  const handleSave = async () => {
    if (!formData.scientific_name.trim()) {
      showToast('Scientific name is required', 'error');
      return;
    }

    const featuredImageUrl = formData.featured_image_url?.trim();
    const featuredImageCredit = formData.featured_image_credit?.trim();
    const featuredImageSex = normalizeImageSex(formData.featured_image_sex || '');
    const additionalImageUrls = (formData.additional_image_urls || '')
      .split(/\r?\n|,/) 
      .map((url) => url.trim())
      .filter(Boolean);
    const additionalImageCredits = (formData.additional_image_credits || '')
      .split(/\r?\n/)
      .map((credit) => credit.trim());
    const additionalImageSexes = (formData.additional_image_sexes || '')
      .split(/\r?\n/)
      .map((sex) => normalizeImageSex(sex));
    // Only rebuild images if the user changed the URL fields, credits, or sex tags
    // Otherwise preserve existing DB images with their metadata
    let images = [];
    const originalAdditionalUrls = dbImagesBackup
      .filter((img) => !img.is_primary)
      .map((img) => img.image_url)
      .join('\n');

    const originalAdditionalCredits = dbImagesBackup
      .filter((img) => !img.is_primary)
      .map((img) => img.image_credit || '')
      .join('\n');

    const originalAdditionalSexes = dbImagesBackup
      .filter((img) => !img.is_primary)
      .map((img) => img.sex || '')
      .join('\n');

    const originalFeatured = dbImagesBackup.find((img) => img.is_primary) || {};
    const originalFeaturedUrl = originalFeatured.image_url || '';
    const originalFeaturedCredit = originalFeatured.image_credit || '';
    const originalFeaturedSex = originalFeatured.sex || '';

    const urlsChanged = formData.additional_image_urls !== originalAdditionalUrls;
    const creditsChanged = formData.additional_image_credits !== originalAdditionalCredits;
    const sexesChanged = (formData.additional_image_sexes || '') !== originalAdditionalSexes;
    const featuredChanged =
      (formData.featured_image_url || '') !== originalFeaturedUrl ||
      (formData.featured_image_credit || '') !== originalFeaturedCredit ||
      (formData.featured_image_sex || '') !== originalFeaturedSex;

    if (editingId && !urlsChanged && !creditsChanged && !sexesChanged && !featuredChanged && pendingImages.featured === null && pendingImages.additional.length === 0) {
      // No changes to URLs, credits, sex tags, or uploads - use DB images as-is
      const dbImages = dbImagesBackup.filter((img) => Boolean(img.image_url));
      images = dbImages.map((img) => ({
        image_url: img.image_url,
        image_credit: img.is_primary ? (featuredImageCredit || img.image_credit || null) : img.image_credit,
        sex: img.is_primary ? featuredImageSex : (img.sex || null),
        is_primary: img.is_primary,
      }));
    } else {
      // User changed URLs/metadata or uploaded files - rebuild images array
      const uniqueUrls = [...new Set([
        ...(featuredImageUrl ? [featuredImageUrl] : []),
        ...additionalImageUrls,
      ])];

      images = uniqueUrls.map((imageUrl, idx) => ({
        image_url: imageUrl,
        image_credit: idx === 0
          ? featuredImageCredit || null
          : (additionalImageCredits[idx - 1] || null),
        sex: idx === 0
          ? featuredImageSex
          : (additionalImageSexes[idx - 1] || null),
        is_primary: idx === 0,
      }));
    }

    const payload = {
      scientific_name: formData.scientific_name,
      english_name: formData.english_name,
      bengali_name: formData.bengali_name,
      category: formData.category,
      origin: formData.origin || 'native',
      description: formData.description,
      habitat: formData.habitat,
      conservation_status: formData.conservation_status,
      conservation_status_year: formData.conservation_status_year || null,
      bd_conservation_status: formData.bd_conservation_status || null,
      bd_conservation_status_year: formData.bd_conservation_status_year || null,
      residency_status: formData.residency_status,
      references: formData.references,
      external_links: formData.external_links,
      location_coordinates: formData.location_coordinates,
      video_url: (formData.video_url || '').trim() || null,
      audio_url: (formData.audio_url || '').trim() || null,
      audio_credit: (formData.audio_credit || '').trim() || null,
      status: formData.status,
      taxonomy: formData.taxonomy,
      images,
    };

    try {
      let speciesIdForUploads = editingId;

      if (editingId) {
        await speciesAPI.update(editingId, payload);
        showToast('Species updated successfully');
      } else {
        const created = await speciesAPI.create(payload);
        speciesIdForUploads = created?.data?.id;
        showToast('Species created successfully');
      }

      if (speciesIdForUploads && (pendingImages.featured || pendingImages.additional.length > 0)) {
        try {
          if (pendingImages.featured) {
              await speciesAPI.uploadImage(speciesIdForUploads, pendingImages.featured, true, featuredImageCredit, featuredImageSex || '');
          }

          if (pendingImages.additional.length > 0) {
            for (let i = 0; i < pendingImages.additional.length; i++) {
              const file = pendingImages.additional[i];
              const fileCredit = additionalImageCredits[additionalImageUrls.length + i] || additionalImageCredits[i] || '';
              const fileSex = additionalImageSexes[additionalImageUrls.length + i] || additionalImageSexes[i] || '';
              await speciesAPI.uploadImage(speciesIdForUploads, file, false, fileCredit, fileSex);
            }
          }

          showToast('Images uploaded successfully');
        } catch (uploadErr) {
          showToast(uploadErr.message || 'Species saved, but one or more image uploads failed.', 'error');
        }
      }

      setShowForm(false);
      setPendingImages({ featured: null, additional: [] });
      fetchSpecies();
    } catch (err) {
      showToast(err.message || 'Failed to save', 'error');
    }
  };  return (
    <div>
      {/* Toast notification */}
      {toast && <Toast message={toast.message} type={toast.type} />}

      {/* Header row */}
      <div className="admin-section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '4px' }}>
            {isAdmin ? 'Species Manager' : 'My Submissions'}
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
            {pagination.totalRecords ?? '—'} total records
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          {isAdmin && (
            <button
              className="btn btn-secondary"
              onClick={() => navigate('/admin/database/export')}
              title="Open Export Database page"
            >
              Export DB
            </button>
          )}
          {isAdmin && (
            <button
              className="btn btn-secondary"
              onClick={() => navigate('/admin/database/import')}
              title="Open Import Database page"
            >
              Import DB
            </button>
          )}
          <button
            className="btn btn-primary"
            id="btn-create-species"
            onClick={() => navigate('/admin/species/add')}
            onMouseEnter={() => preloadRoute('/admin/species/add')}
            onFocus={() => preloadRoute('/admin/species/add')}
            onTouchStart={() => preloadRoute('/admin/species/add')}
          >
            <span>+</span> Add New Species
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-bar">
        <select
          className="filter-select"
          id="filter-status"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
        >
          <option value="">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="pending_review">Pending Review</option>
          <option value="published">Published</option>
        </select>
        <select
          className="filter-select"
          id="filter-category"
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
        >
          <option value="">All Categories</option>
          <option value="flora">Flora</option>
          <option value="fauna">Fauna</option>
        </select>
        <input
          className="filter-select"
          type="search"
          id="filter-search"
          placeholder="Quick search by name, ID, or family"
          value={searchTerm}
          onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
          style={{ minWidth: '240px' }}
        />
      </div>

      {/* Species Table */}
      {loading ? <LoadingSpinner /> : species.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">No Result</div>
          <h3>No species found</h3>
          <p>Try adjusting your filters or add a new species.</p>
        </div>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" id="species-table">
              <thead>
                <tr>
                  <th>Species</th>
                  <th>Category</th>
                  <th>Family</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {species.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: '14px' }}>{s.english_name || s.scientific_name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>{s.scientific_name}</div>
                      {s.bengali_name && <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{s.bengali_name}</div>}
                    </td>
                    <td>
                      <span className={`species-card-category ${s.category}`} style={{ position: 'static' }}>
                        {s.category}
                      </span>
                    </td>
                    <td style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{s.family || '—'}</td>
                    <td>
                      <StatusBadge status={s.status} />
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {s.updated_at ? new Date(s.updated_at).toLocaleDateString() : '—'}
                    </td>
                    <td>
                      <div className="actions">
                        {s.status === 'published' ? (
                          <a
                            href={s.status === 'published'
                              ? `/species/${s.public_id || s.id}`
                              : `/species/preview/${s.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                            title="View live published page"
                            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                            View
                          </a>
                        ) : (
                          <a
                            href={`/species/preview/${s.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                            title="Preview unpublished draft"
                            style={{
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              background: '#fef3c7',
                              color: '#92400e',
                              borderColor: '#fde68a',
                              fontWeight: 600,
                            }}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                            Preview
                          </a>
                        )}
                        <button className="btn btn-secondary btn-sm" onClick={() => openEdit(s.id)} title="Edit">
                          Edit
                        </button>
                        {s.status === 'draft' && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => advanceStatus(s.id, s.status)}
                            title="Submit for Review"
                          >
                            Submit for Review
                          </button>
                        )}
                        {isAdmin && s.status === 'pending_review' && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => advanceStatus(s.id, s.status)}
                            title="Approve and Publish"
                          >
                            Approve and Publish
                          </button>
                        )}
                        {s.status !== 'draft' && (
                          <button className="btn btn-secondary btn-sm" onClick={() => revertToDraft(s.id)} title="Revert to Draft">
                            Draft
                          </button>
                        )}
                        {(isAdmin || s.status !== 'published') && (
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(s.id, s.scientific_name)} title="Delete">
                            Delete
                          </button>
                        )}
                        <button
                          className="btn btn-info btn-sm"
                          onClick={async () => {
                            if (!window.confirm(`Enrich "${s.scientific_name}" with external data?`)) return;
                            setEnrichingId(s.id);
                            showToast('Starting enrichment...', 'success');
                            try {
                              const res = await speciesAPI.enrich(s.id);
                              console.log('Enrich response:', res);
                              const addedImages = res.data?.images_added ?? 0;
                              const addedCoords = res.data?.coords_added ?? 0;
                              const addedRefs = res.data?.references_added ? ', +references' : '';
                              const addedAudio = res.data?.audio_added ? ', +audio' : '';
                              const addedVideo = res.data?.video_added ? ', +video' : '';
                              showToast(`Enriched: +${addedImages} images, +${addedCoords} coords${addedRefs}${addedAudio}${addedVideo}`, 'success');
                              await fetchSpecies();
                              // Auto-open edit form to show enriched data with credits
                              setTimeout(() => openEdit(s.id), 300);
                            } catch (err) {
                              console.error('Enrich failed:', err);
                              showToast(err.message || 'Enrichment failed — check server logs', 'error');
                            } finally {
                              setEnrichingId(null);
                            }
                          }}
                          title="Enrich from Wikipedia/GBIF"
                          disabled={enrichingId === s.id}
                        >
                          {enrichingId === s.id ? 'Enriching…' : 'Enrich'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="pagination">
              <button disabled={!pagination.hasPreviousPage} onClick={() => setPage(page - 1)}>Prev</button>
              {Array.from({ length: Math.min(pagination.totalPages, 7) }, (_, i) => {
                const p = i + 1;
                return (
                  <button key={p} className={page === p ? 'active' : ''} onClick={() => setPage(p)}>
                    {p}
                  </button>
                );
              })}
              <button disabled={!pagination.hasNextPage} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}

      {/* Create/Edit Modal */}
      {showForm && (
        <SpeciesFormModal
          formData={formData}
          setFormData={setFormData}
          pendingImages={pendingImages}
          setPendingImages={setPendingImages}
          editingId={editingId}
          onSave={handleSave}
          onClose={() => setShowForm(false)}
        />
      )}
    </div>
  );
}

// ============================================================
//  GBIF IMPORT TAB — Search GBIF + Preview + Import as Draft
// ============================================================
function GBIFImportTab() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [totalResults, setTotalResults] = useState(0);

  // Preview / import state
  const [preview, setPreview] = useState(null);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Search GBIF
  const handleSearch = async (e) => {
    e?.preventDefault();
    if (!query.trim() || query.trim().length < 2) return;
    setSearching(true);
    setResults([]);
    setPreview(null);
    try {
      const res = await gbifAPI.search(query, 15);
      setResults(res.data || []);
      setTotalResults(res.totalResults || 0);
    } catch {
      showToast('GBIF search failed', 'error');
    } finally {
      setSearching(false);
    }
  };

  // Fetch detailed GBIF species and show preview
  const handlePreview = async (gbifKey) => {
    setImporting(true);
    try {
      const res = await gbifAPI.getSpecies(gbifKey);
      setPreview(res.data);
    } catch {
      showToast('Could not fetch GBIF details', 'error');
    } finally {
      setImporting(false);
    }
  };

  // Import into FFDB as draft
  const handleImport = async () => {
    if (!preview) return;
    setImporting(true);
    try {
      const payload = {
        scientific_name: preview.scientific_name,
        english_name: preview.english_name,
        bengali_name: preview.bengali_name,
        category: preview.category || 'flora',
        description: preview.description,
        habitat: preview.habitat || '',
        conservation_status: preview.conservation_status,
        status: 'draft',
        taxonomy: preview.taxonomy,
        images: preview.gbif_images?.map((img, idx) => ({
          image_url: img.url,
          image_credit: [img.creator, img.rightsHolder, img.license, img.source]
            .filter(Boolean)
            .join(' · '),
          is_primary: idx === 0,
        })) || [],
      };
      await speciesAPI.create(payload);
      showToast(`"${preview.scientific_name}" imported as draft!`);
      setPreview(null);
    } catch (err) {
      showToast(err.message || 'Import failed', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      {toast && <Toast message={toast.message} type={toast.type} />}

      <div className="admin-section-header" style={{ marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '4px' }}>Import from GBIF</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
            Search the <a href="https://www.gbif.org" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-primary)', textDecoration: 'underline' }}>Global Biodiversity Information Facility</a> and import species data into FFDB as a draft.
          </p>
        </div>
      </div>

      {/* Search bar */}
      <form onSubmit={handleSearch} style={{ marginBottom: '28px' }}>
        <div className="search-bar-wrap" style={{ maxWidth: '640px' }}>
          <svg className="search-icon" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            type="search"
            id="gbif-search-input"
            placeholder="Search GBIF (e.g. Panthera tigris, Mangifera indica)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="search-bar-btn" disabled={searching}>
            {searching ? 'Searching...' : 'Search'}
          </button>
        </div>
      </form>

      {/* Initial empty prompt before first search */}
      {!searching && results.length === 0 && !query && (
        <div style={{
          background: 'var(--bg-card)',
          border: '1px dashed var(--border-color)',
          borderRadius: 'var(--radius)',
          padding: '40px 24px',
          textAlign: 'center',
          color: 'var(--text-muted)',
          maxWidth: '640px',
        }}>
          <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text-primary)', marginBottom: '6px' }}>
            Search by scientific or common name
          </div>
          <p style={{ margin: 0, fontSize: '13.5px' }}>
            Select any matching record to preview its taxonomy, description, and reference images before importing as a draft.
          </p>
        </div>
      )}

      {/* Layout: results + preview side by side */}
      <div className="gbif-layout" style={{ display: 'grid', gridTemplateColumns: preview ? '1fr 1fr' : '1fr', gap: '24px', alignItems: 'start' }}>
        {/* Results list */}
        {results.length > 0 && (
          <div>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', fontWeight: 500 }}>
              Showing {results.length} of {totalResults.toLocaleString()} results
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {results.map((r) => (
                <button
                  key={r.gbif_key}
                  type="button"
                  onClick={() => handlePreview(r.gbif_key)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '14px 18px',
                    background: preview?.gbif_key === r.gbif_key ? 'var(--accent-subtle)' : 'var(--bg-card)',
                    border: `1px solid ${preview?.gbif_key === r.gbif_key ? 'var(--accent-primary)' : 'var(--border-color)'}`,
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                    transition: 'var(--transition-fast)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '14px', fontStyle: 'italic', color: 'var(--text-primary)' }}>{r.scientific_name}</div>
                    {r.english_name && <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>{r.english_name}</div>}
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                      {[r.family, r.order, r.kingdom].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <span className="status-badge draft" style={{ flexShrink: 0 }}>
                    {r.status}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Search empty state */}
        {!searching && results.length === 0 && query && (
          <div className="empty-state" style={{ padding: '60px 20px' }}>
            <div className="empty-state-icon">No Result</div>
            <h3>No results</h3>
            <p>Try a different search term.</p>
          </div>
        )}

        {/* Preview panel */}
        {preview && (
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius)',
            padding: '24px',
            position: 'sticky',
            top: '76px',
            boxShadow: 'var(--shadow)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 700, fontStyle: 'italic', marginBottom: '4px' }}>
                  {preview.scientific_name}
                </h3>
                {preview.english_name && (
                  <div style={{ fontSize: '15px', color: 'var(--text-secondary)' }}>{preview.english_name}</div>
                )}
                {preview.bengali_name && (
                  <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>{preview.bengali_name}</div>
                )}
              </div>
              {preview.category && (
                <span className={`species-card-category ${preview.category}`} style={{ position: 'static' }}>
                  {preview.category}
                </span>
              )}
            </div>

            {/* Taxonomy */}
            {preview.taxonomy && (
              <table className="taxonomy-table" style={{ marginBottom: '16px' }}>
                <tbody>
                  {Object.entries(preview.taxonomy).map(([key, val]) => val ? (
                    <tr key={key}>
                      <td>{key}</td>
                      <td>{val}</td>
                    </tr>
                  ) : null)}
                </tbody>
              </table>
            )}

            {/* Description */}
            {preview.description && (
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: '16px', maxHeight: '120px', overflow: 'auto' }}>
                {preview.description.substring(0, 500)}{preview.description.length > 500 ? '…' : ''}
              </p>
            )}

            {/* Conservation status */}
            {preview.conservation_status && (
              <div style={{ marginBottom: '16px', fontSize: '13px' }}>
                <strong>Conservation Status: </strong>
                <span className={`conservation-badge ${preview.conservation_status.toLowerCase()}`}>
                  {preview.conservation_status}
                </span>
              </div>
            )}

            {/* GBIF images preview */}
            {preview.gbif_images?.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  GBIF Images ({preview.gbif_images.length})
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {preview.gbif_images.slice(0, 4).map((img, i) => (
                    <SafeImage
                      key={i}
                      src={img.url}
                      alt={`GBIF image ${i + 1}`}
                      style={{
                        width: '80px',
                        height: '60px',
                        objectFit: 'cover',
                        borderRadius: '6px',
                        border: '1px solid var(--border-color)',
                      }}
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Import button */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
              <button
                className="btn btn-primary"
                id="btn-gbif-import"
                onClick={handleImport}
                disabled={importing}
                style={{ flex: 1 }}
              >
                {importing ? 'Importing...' : 'Import as Draft'}
              </button>
              <button className="btn btn-secondary" onClick={() => setPreview(null)}>
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Database import/export is handled on separate pages.

// ============================================================
//  REPORTS MANAGER TAB — View and manage user reports
// ============================================================
function ReportsManagerTab() {
  const [reports, setReports] = useState([]);
  const [pagination, setPagination] = useState({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [stats, setStats] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Fetch reports list
  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (statusFilter) params.status = statusFilter;
      
      const [reportsRes, statsRes] = await Promise.all([
        fetch(`/api/reports/admin?${new URLSearchParams(params)}`).then(r => r.json()),
        fetch('/api/reports/admin/stats').then(r => r.json())
      ]);

      setReports(reportsRes.data || []);
      setPagination(reportsRes.pagination || {});
      if (statsRes.data) setStats(statsRes.data);
    } catch (err) {
      console.error('Failed to fetch reports:', err);
      showToast('Failed to load reports', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  const updateStatus = async (reportId, newStatus) => {
    try {
      await fetch(`/api/reports/admin/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      showToast('Report status updated');
      fetchReports();
    } catch (err) {
      showToast('Failed to update status', 'error');
    }
  };

  return (
    <div>
      {toast && <Toast message={toast.message} type={toast.type} />}

      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '4px' }}>User Reports</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Problems and issues reported by users. Track and resolve each issue.
        </p>
      </div>

      {/* Stats cards */}
      {stats && (
        <div className="stats-grid" style={{ marginBottom: '24px' }}>
          <div className="stat-card" style={{ borderTop: '3px solid #f9a825' }}>
            <h3>Open</h3>
            <div className="value" style={{ color: '#f9a825' }}>{stats.open_count}</div>
          </div>
          <div className="stat-card" style={{ borderTop: '3px solid #0066cc' }}>
            <h3>In Progress</h3>
            <div className="value" style={{ color: '#0066cc' }}>{stats.in_progress_count}</div>
          </div>
          <div className="stat-card" style={{ borderTop: '3px solid #2d8a4e' }}>
            <h3>Resolved</h3>
            <div className="value" style={{ color: '#2d8a4e' }}>{stats.resolved_count}</div>
          </div>
          <div className="stat-card" style={{ borderTop: '3px solid #666' }}>
            <h3>Total</h3>
            <div className="value" style={{ color: '#666' }}>{stats.total}</div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="filters-bar">
        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {/* Reports Table */}
      {loading ? <LoadingSpinner /> : reports.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">No Report</div>
          <h3>No reports found</h3>
          <p>There are no problem reports yet.</p>
        </div>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Species</th>
                  <th>Status</th>
                  <th>Reported</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((report) => (
                  <tr key={report.id}>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '4px' }}>
                        {report.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                        {report.description.substring(0, 60)}
                        {report.description.length > 60 ? '...' : ''}
                      </div>
                      {report.email && (
                        <div style={{ fontSize: '11px', color: '#666', marginTop: '4px' }}>
                          {report.email}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: '13px' }}>
                      {report.scientific_name ? (
                        <div>
                          <div style={{ fontStyle: 'italic' }}>{report.scientific_name}</div>
                          {report.english_name && (
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              {report.english_name}
                            </div>
                          )}
                        </div>
                      ) : report.species_id ? (
                        <div>Species #{report.species_id}</div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td>
                      <select
                        value={report.status}
                        onChange={(e) => updateStatus(report.id, e.target.value)}
                        style={{
                          padding: '6px 8px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-color)',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          background: 'var(--bg-primary)',
                          color: report.status === 'open' ? '#f9a825' : report.status === 'in_progress' ? '#0066cc' : '#2d8a4e',
                        }}
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {report.created_at ? new Date(report.created_at).toLocaleDateString() : '—'}
                    </td>
                    <td>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setSelectedReport(report)}
                        title="View full details"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="pagination">
              <button disabled={!pagination.hasPreviousPage} onClick={() => setPage(page - 1)}>Prev</button>
              {Array.from({ length: Math.min(pagination.totalPages, 7) }, (_, i) => {
                const p = i + 1;
                return (
                  <button key={p} className={page === p ? 'active' : ''} onClick={() => setPage(p)}>
                    {p}
                  </button>
                );
              })}
              <button disabled={!pagination.hasNextPage} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}

      {/* Report Details Popup - Identical structure & styling to Edit Species popup */}
      {selectedReport && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 2000, padding: '20px',
          }}
          onClick={() => setSelectedReport(null)}
        >
          <div
            className="admin-form"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxHeight: '90vh', overflowY: 'auto', width: '100%', maxWidth: '600px',
              animation: 'fadeInUp 0.25s ease',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '22px', fontWeight: 700 }}>
                Problem Report #{selectedReport.id}
              </h2>
              <button
                onClick={() => setSelectedReport(null)}
                style={{ background: 'none', border: 'none', fontSize: '22px', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                X
              </button>
            </div>

            <div style={{ display: 'grid', gap: '16px', marginBottom: '20px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                  Problem Title
                </label>
                <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {selectedReport.title}
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                  Description
                </label>
                <div className="form-control" style={{ minHeight: '100px', whiteSpace: 'pre-wrap', lineHeight: 1.6, background: 'var(--bg-primary)' }}>
                  {selectedReport.description}
                </div>
              </div>

              <div className="form-row">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                    Related Species
                  </label>
                  <div className="form-control" style={{ background: 'var(--bg-primary)' }}>
                    {selectedReport.scientific_name || selectedReport.public_id || selectedReport.species_id ? (
                      <div>
                        <div style={{ fontStyle: 'italic', fontWeight: 600 }}>{selectedReport.scientific_name || 'Species record'}</div>
                        {selectedReport.english_name && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{selectedReport.english_name}</div>}
                        <div style={{ marginTop: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>ID: {selectedReport.public_id || selectedReport.species_id}</div>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>None specified</span>
                    )}
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                    Reporter Contact
                  </label>
                  <div className="form-control" style={{ background: 'var(--bg-primary)' }}>
                    {selectedReport.email ? (
                      <div style={{ fontWeight: 500, wordBreak: 'break-all' }}>{selectedReport.email}</div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>Anonymous user</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                  Status
                </label>
                <select
                  className="form-control"
                  value={selectedReport.status}
                  onChange={(e) => {
                    const newStatus = e.target.value;
                    setSelectedReport(prev => ({ ...prev, status: newStatus }));
                    updateStatus(selectedReport.id, newStatus);
                  }}
                  style={{
                    fontWeight: 600,
                    color: selectedReport.status === 'open' ? '#f9a825' : selectedReport.status === 'in_progress' ? '#0066cc' : '#2d8a4e',
                  }}
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
              <button className="btn btn-secondary" onClick={() => setSelectedReport(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NoticeManagerTab() {
  const [form, setForm] = useState({ title: '', message: '', style: 'info', is_active: false, starts_at: '', ends_at: '', dismissible: true });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const messageRef = useRef(null);

  useEffect(() => {
    noticeAPI.getAdmin().then((res) => {
      const notice = res.data;
      if (!notice) return;
      const toInput = (value) => value ? new Date(value).toISOString().slice(0, 16) : '';
      setForm({
        title: notice.title || '',
        message: notice.message || '',
        style: notice.style || 'info',
        is_active: Boolean(notice.is_active),
        starts_at: toInput(notice.starts_at),
        ends_at: toInput(notice.ends_at),
        dismissible: notice.dismissible !== false,
      });
    }).finally(() => setLoading(false));
  }, []);

  const updateField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const formatMessage = (tag, attributes = '') => {
    const textarea = messageRef.current;
    const start = textarea?.selectionStart ?? form.message.length;
    const end = textarea?.selectionEnd ?? start;
    const selected = form.message.slice(start, end) || 'text';
    const replacement = `<${tag}${attributes}>${selected}</${tag}>`;
    const message = `${form.message.slice(0, start)}${replacement}${form.message.slice(end)}`;
    updateField('message', message);
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start, start + replacement.length);
    });
  };

  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!form.message.trim()) {
      showToast('Notice message is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await noticeAPI.update({
        ...form,
        title: form.title.trim() || null,
        message: form.message.trim(),
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
      });
      showToast('Site notice saved.');
    } catch (err) {
      showToast(err.message || 'Failed to save site notice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const previewToneMap = {
    info: { bg: 'rgba(13, 124, 102, 0.08)', border: 'rgba(13, 124, 102, 0.25)', color: 'var(--accent-primary)' },
    warning: { bg: 'rgba(249, 168, 37, 0.1)', border: 'rgba(249, 168, 37, 0.3)', color: '#d97706' },
    success: { bg: 'rgba(45, 138, 78, 0.1)', border: 'rgba(45, 138, 78, 0.28)', color: '#2d8a4e' },
    urgent: { bg: 'rgba(211, 47, 47, 0.08)', border: 'rgba(211, 47, 47, 0.28)', color: '#d32f2f' },
  };
  const previewTone = previewToneMap[form.style] || previewToneMap.info;

  return (
    <section>
      {toast && <Toast message={toast.message} type={toast.type} />}

      <div className="admin-section-header" style={{ marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '4px' }}>Site Notice</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
            Show an optional announcement banner below the public navigation bar.
          </p>
        </div>
        <span className={`status-badge ${form.is_active ? 'published' : 'draft'}`}>
          {form.is_active ? 'Active' : 'Inactive'}
        </span>
      </div>

      <form onSubmit={handleSave} className="admin-form" style={{ maxWidth: '820px' }}>
        <div className="form-group">
          <label>Title (optional)</label>
          <input
            className="form-control"
            value={form.title}
            onChange={(e) => updateField('title', e.target.value)}
            maxLength={255}
            placeholder="e.g. Scheduled Maintenance or New Release"
          />
        </div>

        <div className="form-group">
          <label>Message (rich text or HTML) *</label>
          <div className="site-notice-editor-toolbar" aria-label="Message formatting" style={{ marginBottom: '8px' }}>
            <button type="button" onClick={() => formatMessage('strong')}><strong>B</strong></button>
            <button type="button" onClick={() => formatMessage('em')}><em>I</em></button>
            <button type="button" onClick={() => formatMessage('u')}><u>U</u></button>
            <button type="button" onClick={() => formatMessage('a', ' href="https://"')}>Link</button>
            <button type="button" onClick={() => formatMessage('ul')}>&bull; List</button>
          </div>
          <textarea
            ref={messageRef}
            className="form-control"
            value={form.message}
            onChange={(e) => updateField('message', e.target.value)}
            maxLength={2000}
            rows={5}
            required
            placeholder="Write the announcement message..."
          />
          <small style={{ color: 'var(--text-muted)', display: 'block', marginTop: '6px' }}>
            Allowed formatting: bold, italic, underline, links, paragraphs, and lists. Unsafe HTML is removed when saved.
          </small>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Banner Style</label>
            <select className="form-control" value={form.style} onChange={(e) => updateField('style', e.target.value)}>
              <option value="info">Informational</option>
              <option value="warning">Warning</option>
              <option value="success">Success</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="form-group">
            <label>Starts (optional)</label>
            <input className="form-control" type="datetime-local" value={form.starts_at} onChange={(e) => updateField('starts_at', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Ends (optional)</label>
            <input className="form-control" type="datetime-local" value={form.ends_at} onChange={(e) => updateField('ends_at', e.target.value)} />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', padding: '14px 16px', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0, cursor: 'pointer', fontSize: '14px' }}>
            <input type="checkbox" checked={form.is_active} onChange={(e) => updateField('is_active', e.target.checked)} />
            <span>Show notice when active and within schedule</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0, cursor: 'pointer', fontSize: '14px' }}>
            <input type="checkbox" checked={form.dismissible} onChange={(e) => updateField('dismissible', e.target.checked)} />
            <span>Allow visitors to dismiss the notice</span>
          </label>
        </div>

        {form.message.trim() && (
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
              Banner Preview
            </div>
            <div style={{
              padding: '12px 16px',
              borderRadius: 'var(--radius-sm)',
              background: previewTone.bg,
              border: `1px solid ${previewTone.border}`,
              fontSize: '13.5px',
              color: 'var(--text-primary)',
            }}>
              {form.title.trim() && (
                <strong style={{ color: previewTone.color, marginRight: '8px' }}>{form.title.trim()}:</strong>
              )}
              <span>{form.message.replace(/<[^>]+>/g, ' ').trim()}</span>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Notice'}
          </button>
        </div>
      </form>
    </section>
  );
}

function TeamManagerTab() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '',
    role: '',
    bio: '',
    image_url: '',
    sort_order: 0,
    is_active: true,
  });
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await teamAPI.getAdmin();
      setMembers(res.data || []);
    } catch (err) {
      showToast(err.message || 'Failed to load team', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const resetForm = () => {
    setEditingId(null);
    setForm({ name: '', role: '', bio: '', image_url: '', sort_order: 0, is_active: true });
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.role.trim()) {
      showToast('Name and role are required', 'error');
      return;
    }

    const payload = {
      name: form.name,
      role: form.role,
      bio: form.bio,
      image_url: form.image_url,
      sort_order: Number(form.sort_order) || 0,
      is_active: Boolean(form.is_active),
    };

    try {
      if (editingId) {
        await teamAPI.update(editingId, payload);
        showToast('Team member updated');
      } else {
        await teamAPI.create(payload);
        showToast('Team member added');
      }

      resetForm();
      fetchMembers();
    } catch (err) {
      showToast(err.message || 'Failed to save team member', 'error');
    }
  };

  const startEdit = (member) => {
    setEditingId(member.id);
    setForm({
      name: member.name || '',
      role: member.role || '',
      bio: member.bio || '',
      image_url: member.image_url || '',
      sort_order: member.sort_order || 0,
      is_active: member.is_active !== false,
    });
  };

  const removeMember = async (member) => {
    if (!window.confirm(`Delete team member "${member.name}"?`)) return;
    try {
      await teamAPI.delete(member.id);
      showToast('Team member deleted');
      fetchMembers();
    } catch (err) {
      showToast(err.message || 'Failed to delete', 'error');
    }
  };

  return (
    <div>
      {toast && <Toast message={toast.message} type={toast.type} />}

      <div className="admin-section-header" style={{ marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '4px' }}>Team Manager</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
            Add team members and roles shown on the public Team page.
          </p>
        </div>
        <span className="status-badge published">
          {members.length} {members.length === 1 ? 'member' : 'members'}
        </span>
      </div>

      <div className="admin-form" style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 16px 0' }}>
          {editingId ? `Edit Team Member` : 'Add New Team Member'}
        </h3>

        <div className="form-row">
          <div className="form-group">
            <label>Name *</label>
            <input className="form-control" value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="Full name" />
          </div>
          <div className="form-group">
            <label>Role *</label>
            <input className="form-control" value={form.role} onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value }))} placeholder="e.g. Project Lead" />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Image URL</label>
            <input className="form-control" value={form.image_url} onChange={(e) => setForm((prev) => ({ ...prev, image_url: e.target.value }))} placeholder="https://example.com/photo.jpg" />
          </div>
          <div className="form-group">
            <label>Sort Order</label>
            <input className="form-control" type="number" value={form.sort_order} onChange={(e) => setForm((prev) => ({ ...prev, sort_order: e.target.value }))} />
          </div>
        </div>

        <div className="form-group">
          <label>Bio</label>
          <textarea className="form-control" rows={3} value={form.bio} onChange={(e) => setForm((prev) => ({ ...prev, bio: e.target.value }))} placeholder="Short bio (optional)" />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', paddingTop: '4px' }}>
          <label htmlFor="team-is-active" style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0, cursor: 'pointer', fontSize: '14px' }}>
            <input
              id="team-is-active"
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((prev) => ({ ...prev, is_active: e.target.checked }))}
            />
            <span>Show on Team page</span>
          </label>

          <div style={{ display: 'flex', gap: '10px' }}>
            {editingId && (
              <button type="button" className="btn btn-secondary" onClick={resetForm}>
                Cancel Edit
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={handleSubmit}>
              {editingId ? 'Update Team Member' : 'Add Team Member'}
            </button>
          </div>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : members.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">Team</div>
          <h3>No team members yet</h3>
          <p>Use the form above to add your first team member.</p>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Order</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const initials = (member.name || '?')
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')
                  .toUpperCase();
                return (
                  <tr key={member.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        {member.image_url ? (
                          <SafeImage
                            src={member.image_url}
                            alt={member.name}
                            style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border-color)', flexShrink: 0 }}
                          />
                        ) : (
                          <div style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '50%',
                            background: 'var(--accent-subtle)',
                            color: 'var(--accent-primary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '13px',
                            flexShrink: 0,
                          }}>
                            {initials}
                          </div>
                        )}
                        <div>
                          <div style={{ fontWeight: 600 }}>{member.name}</div>
                          {member.bio && (
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', maxWidth: '340px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {member.bio}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>{member.role}</td>
                    <td>{member.sort_order ?? 0}</td>
                    <td>
                      <span className={`status-badge ${member.is_active ? 'published' : 'draft'}`}>
                        {member.is_active ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td>
                      <div className="actions">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => startEdit(member)}>Edit</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => removeMember(member)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ============================================================
//  SPECIES FORM MODAL — Create or Edit
// ============================================================
function SpeciesFormModal({ formData, setFormData, pendingImages, setPendingImages, editingId, onSave, onClose }) {
  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };
  const updateTaxonomy = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      taxonomy: { ...prev.taxonomy, [field]: value },
    }));
  };

  // Handle Escape key & lock body scroll so modal stays centered on mobile/desktop
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  // Handle coordinates JSON
  const [enriching, setEnriching] = useState(false);
  const [coordsText, setCoordsText] = useState(
    formData.location_coordinates?.length
      ? JSON.stringify(formData.location_coordinates, null, 2)
      : ''
  );
  const updateCoords = (text) => {
    setCoordsText(text);
    if (!text.trim()) {
      updateField('location_coordinates', []);
      return;
    }
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) updateField('location_coordinates', parsed);
    } catch { /* ignore parse errors while typing */ }
  };

  const handleFeaturedFileChange = (e) => {
    const file = e.target.files[0];
    setPendingImages((prev) => ({
      ...prev,
      featured: file || null,
    }));
  };

  const handleAdditionalFilesChange = (e) => {
    const files = Array.from(e.target.files || []);
    setPendingImages((prev) => ({
      ...prev,
      additional: files,
    }));
  };

  const [nameExists, setNameExists] = useState(false);
  const [checkingName, setCheckingName] = useState(false);

  useEffect(() => {
    if (editingId) return; // Do not check when editing an existing species
    const name = formData.scientific_name?.trim();
    if (!name) {
      setNameExists(false);
      setCheckingName(false);
      return;
    }

    setCheckingName(true);
    const timer = setTimeout(async () => {
      try {
        const res = await speciesAPI.checkName(name);
        setNameExists(res.exists);
      } catch {
        setNameExists(false);
      } finally {
        setCheckingName(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [formData.scientific_name, editingId]);

  const handleEnrich = async () => {
    if (!window.confirm('Fetch external data for this species and populate missing fields?')) return;
    try {
      setEnriching(true);
      const enrichRes = await speciesAPI.enrich(editingId);
      const res = await speciesAPI.getPreview(editingId);
      const s = res.data || {};
      const eData = enrichRes?.data || {};
      setFormData((prev) => {
        const newTaxonomy = { ...prev.taxonomy };
        if (s.taxonomy) {
          ['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'taxonomic_authority', 'authority_year'].forEach(level => {
            if (s.taxonomy[level]) newTaxonomy[level] = s.taxonomy[level];
          });
        }
        return {
          ...prev,
          english_name: s.english_name || prev.english_name,
          bengali_name: s.bengali_name || prev.bengali_name,
          description: s.description || prev.description,
          habitat: s.habitat || prev.habitat,
          location_coordinates: (s.location_coordinates && s.location_coordinates.length > 0) ? s.location_coordinates : prev.location_coordinates,
          conservation_status: s.conservation_status || prev.conservation_status,
          conservation_status_year: s.conservation_status_year || prev.conservation_status_year,
          taxonomy: newTaxonomy,
          external_links: Object.keys(s.external_links || {}).length > 0 ? s.external_links : prev.external_links,
          references: s.references || prev.references,
        };
      });
      if (s.location_coordinates && s.location_coordinates.length > 0) {
        setCoordsText(JSON.stringify(s.location_coordinates, null, 2));
      }

      const images = s.images || [];
      const primary = images.find((img) => img.is_primary) || images[0];
      const additional = images.filter(
        (img) => img !== primary && img.id !== primary?.id && img.image_url !== primary?.image_url
      );
      setFormData((prev) => ({
        ...prev,
        featured_image_url: primary?.image_url || prev.featured_image_url,
        featured_image_credit: primary?.image_credit || prev.featured_image_credit,
        featured_image_sex: primary?.sex || prev.featured_image_sex,
        additional_image_urls: additional.length ? additional.map((i) => i.image_url).join('\n') : prev.additional_image_urls,
        additional_image_credits: additional.length ? additional.map((i) => i.image_credit || '').join('\n') : prev.additional_image_credits,
        additional_image_sexes: additional.length ? additional.map((i) => i.sex || '').join('\n') : prev.additional_image_sexes,
        video_url: prev.video_url || s.video_url || eData.video_url || '',
        audio_url: prev.audio_url || s.audio_url || eData.audio_url || '',
        audio_credit: prev.audio_credit || s.audio_credit || eData.audio_credit || '',
      }));

      try { window.dispatchEvent(new CustomEvent('ffdb:show-toast', { detail: { message: 'Enrichment applied', type: 'success' } })); } catch (e) {}
    } catch (err) {
      console.error('Enrich modal error', err);
      try { window.dispatchEvent(new CustomEvent('ffdb:show-toast', { detail: { message: err.message || 'Enrichment failed', type: 'error' } })); } catch (e) { alert(err.message || 'Enrichment failed'); }
    } finally {
      setEnriching(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingId ? 'Edit Species' : 'New Species'}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
        backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 99999, padding: '12px',
      }}
    >
      <div
        className="admin-form"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxHeight: '92dvh',
          width: '100%',
          maxWidth: '880px',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: '14px',
          boxShadow: '0 24px 64px rgba(0,0,0,0.3)',
          animation: 'fadeInUp 0.2s ease',
        }}
      >
        {/* Sticky Modal Header */}
        <div style={{
          padding: '16px 22px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          background: 'var(--bg-card)',
          flexShrink: 0,
        }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: '19px', fontWeight: 700, margin: 0 }}>
              {editingId ? 'Edit Species' : 'New Species'}
            </h2>
            {formData.scientific_name && (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {formData.scientific_name}{formData.english_name ? ` — ${formData.english_name}` : ''}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            {editingId && (
              <button
                type="button"
                className="btn btn-info btn-sm"
                onClick={handleEnrich}
                disabled={enriching}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                </svg>
                {enriching ? 'Enriching…' : 'Auto-Enrich'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                width: '34px',
                height: '34px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--text-secondary)',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Scrollable Single-Page Modal Body */}
        <div style={{ padding: '20px 22px', overflowY: 'auto', flex: 1, overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch' }}>
          <div className="form-group">
            <label htmlFor="form-scientific-name">Scientific Name *</label>
            <input
              id="form-scientific-name"
              className="form-control"
              value={formData.scientific_name}
              onChange={(e) => updateField('scientific_name', e.target.value)}
              placeholder="e.g. Panthera tigris"
              style={{ fontStyle: 'italic', borderColor: nameExists ? '#dc3545' : undefined }}
            />
            {checkingName && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>Checking availability...</div>}
            {nameExists && !checkingName && (
              <div style={{ fontSize: '12px', color: '#dc3545', marginTop: '4px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                This scientific name already exists in the database.
              </div>
            )}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="form-english-name">English Name</label>
              <input
                id="form-english-name"
                className="form-control"
                value={formData.english_name}
                onChange={(e) => updateField('english_name', e.target.value)}
                placeholder="e.g. Bengal Tiger"
              />
            </div>
            <div className="form-group">
              <label htmlFor="form-bengali-name">Bangla Name (বাংলা)</label>
              <input
                id="form-bengali-name"
                className="form-control"
                value={formData.bengali_name}
                onChange={(e) => updateField('bengali_name', e.target.value)}
                placeholder="e.g. বাঘ"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="form-category">Category *</label>
              <select
                id="form-category"
                className="form-control"
                value={formData.category}
                onChange={(e) => updateField('category', e.target.value)}
              >
                <option value="flora">Flora</option>
                <option value="fauna">Fauna</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="form-origin">Origin</label>
              <select
                id="form-origin"
                className="form-control"
                value={formData.origin || 'native'}
                onChange={(e) => updateField('origin', e.target.value)}
              >
                <option value="native">Native to Bangladesh</option>
                <option value="exotic">Exotic (Non-native)</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="form-residency">Residency Status</label>
              <select
                id="form-residency"
                className="form-control"
                value={formData.residency_status}
                onChange={(e) => updateField('residency_status', e.target.value)}
              >
                <option value="resident">Resident</option>
                <option value="migratory">Migratory</option>
                <option value="summer_visitor">Summer Visitor</option>
                <option value="vagrant">Vagrant</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="form-conservation">Global Conservation Status</label>
              <select
                id="form-conservation"
                className="form-control"
                value={formData.conservation_status}
                onChange={(e) => updateField('conservation_status', e.target.value)}
              >
                <option value="">Not Assessed</option>
                <option value="NE">NE — Not Evaluated</option>
                <option value="DD">DD — Data Deficient</option>
                <option value="LC">LC — Least Concern</option>
                <option value="NT">NT — Near Threatened</option>
                <option value="VU">VU — Vulnerable</option>
                <option value="EN">EN — Endangered</option>
                <option value="CR">CR — Critically Endangered</option>
                <option value="RE">RE — Regionally Extinct</option>
                <option value="EW">EW — Extinct in the Wild</option>
                <option value="EX">EX — Extinct</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="form-global-status-year">Global Assessment Year</label>
              <input id="form-global-status-year" className="form-control" type="number" min="1000" max="2100" value={formData.conservation_status_year} onChange={(e) => updateField('conservation_status_year', e.target.value)} placeholder="e.g. 2022" />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="form-bd-conservation">Bangladesh Conservation Status</label>
              <select id="form-bd-conservation" className="form-control" value={formData.bd_conservation_status} onChange={(e) => updateField('bd_conservation_status', e.target.value)}>
                <option value="">Not assessed</option>
                <option value="NE">NE — Not Evaluated</option>
                <option value="DD">DD — Data Deficient</option>
                <option value="LC">LC — Least Concern</option>
                <option value="NT">NT — Near Threatened</option>
                <option value="VU">VU — Vulnerable</option>
                <option value="EN">EN — Endangered</option>
                <option value="CR">CR — Critically Endangered</option>
                <option value="RE">RE — Regionally Extinct</option>
                <option value="EW">EW — Extinct in the Wild</option>
                <option value="EX">EX — Extinct</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="form-bd-status-year">Bangladesh Assessment Year</label>
              <input id="form-bd-status-year" className="form-control" type="number" min="1000" max="2100" value={formData.bd_conservation_status_year} onChange={(e) => updateField('bd_conservation_status_year', e.target.value)} placeholder="e.g. 2015" />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="form-description">Description</label>
            <textarea
              id="form-description"
              className="form-control"
              value={formData.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="A brief description of the species..."
              rows={4}
            />
          </div>

          <div className="form-group">
            <label htmlFor="form-habitat">Habitat</label>
            <input
              id="form-habitat"
              className="form-control"
              value={formData.habitat}
              onChange={(e) => updateField('habitat', e.target.value)}
              placeholder="e.g. Mangrove forests, Sundarbans"
            />
          </div>

          <div className="form-group">
            <label htmlFor="form-references">References</label>
            <RichTextEditor
              id="form-references"
              value={formData.references}
              onChange={(val) => updateField('references', val)}
              placeholder="Source links, research papers, etc."
            />
          </div>

          <div className="form-group" style={{ border: '1px solid var(--border-color)', padding: '16px', borderRadius: 'var(--radius)', background: 'var(--bg-secondary)', marginTop: '8px' }}>
            <h3 style={{ fontSize: '14px', marginBottom: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>External Links</h3>
            <div className="form-row" style={{ marginBottom: '12px' }}>
              <div style={{ flex: 1 }}>
                <label>Wikipedia URL</label>
                <input type="url" className="form-control" value={formData.external_links?.wikipedia || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, wikipedia: e.target.value })} placeholder="https://wikipedia.org/wiki/..." />
              </div>
              <div style={{ flex: 1 }}>
                <label>iNaturalist URL</label>
                <input type="url" className="form-control" value={formData.external_links?.inaturalist || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, inaturalist: e.target.value })} placeholder="https://inaturalist.org/taxa/..." />
              </div>
            </div>
            <div className="form-row" style={{ marginBottom: '12px' }}>
              <div style={{ flex: 1 }}>
                <label>IUCN Redlist URL</label>
                <input type="url" className="form-control" value={formData.external_links?.iucn || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, iucn: e.target.value })} placeholder="https://iucnredlist.org/species/..." />
              </div>
              <div style={{ flex: 1 }}>
                <label>GBIF URL</label>
                <input type="url" className="form-control" value={formData.external_links?.gbif || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, gbif: e.target.value })} placeholder="https://gbif.org/species/..." />
              </div>
              <div style={{ flex: 1 }}>
                <label>EOL URL</label>
                <input type="url" className="form-control" value={formData.external_links?.eol || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, eol: e.target.value })} placeholder="https://eol.org/pages/..." />
              </div>
            </div>
            <div className="form-row" style={{ marginBottom: '12px' }}>
              <div style={{ flex: 1 }}>
                <label>POWO URL</label>
                <input type="url" className="form-control" value={formData.external_links?.powo || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, powo: e.target.value })} placeholder="https://powo.science.kew.org/taxon/..." />
              </div>
              <div style={{ flex: 1 }}>
                <label>WFO URL</label>
                <input type="url" className="form-control" value={formData.external_links?.wfo || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, wfo: e.target.value })} placeholder="https://www.worldfloraonline.org/taxon/..." />
              </div>
            </div>
            <div className="form-row">
              <div style={{ flex: 1 }}>
                <label>Barcode of Life (BOLD) URL</label>
                <input type="url" className="form-control" value={formData.external_links?.bold || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, bold: e.target.value })} placeholder="https://boldsystems.org/index.php/TaxBrowser_TaxonPage?taxid=..." />
              </div>
              <div style={{ flex: 1 }}>
                <label>Catalogue of Life URL</label>
                <input type="url" className="form-control" value={formData.external_links?.col || ''} onChange={(e) => updateField('external_links', { ...formData.external_links, col: e.target.value })} placeholder="https://www.catalogueoflife.org/data/taxon/..." />
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: '12px' }}>
            <label htmlFor="form-featured-image">Featured Image URL</label>
            <input
              id="form-featured-image"
              className="form-control"
              value={formData.featured_image_url || ''}
              onChange={(e) => updateField('featured_image_url', e.target.value)}
              placeholder="https://example.com/featured-image.jpg"
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="form-featured-image-credit">Featured Image Credit</label>
              <input
                id="form-featured-image-credit"
                className="form-control"
                value={formData.featured_image_credit || ''}
                onChange={(e) => updateField('featured_image_credit', e.target.value)}
                placeholder="e.g. © John Doe, Photo by Jane Smith"
              />
            </div>
            <div className="form-group">
              <label htmlFor="form-featured-image-sex">Featured Image Sex</label>
              <select
                id="form-featured-image-sex"
                className="form-control"
                value={formData.featured_image_sex || ''}
                onChange={(e) => updateField('featured_image_sex', e.target.value)}
              >
                <option value="">Not specified</option>
                <option value="male">♂ Male</option>
                <option value="female">♀ Female</option>
                <option value="both">♂♀ Male &amp; Female</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="form-additional-images">Additional Image URLs (one per line)</label>
              <textarea
                id="form-additional-images"
                className="form-control"
                value={formData.additional_image_urls || ''}
                onChange={(e) => updateField('additional_image_urls', e.target.value)}
                placeholder="https://example.com/image-2.jpg"
                rows={3}
              />
            </div>
            <div className="form-group">
              <label htmlFor="form-additional-image-credits">Additional Image Credits (one per line)</label>
              <textarea
                id="form-additional-image-credits"
                className="form-control"
                value={formData.additional_image_credits || ''}
                onChange={(e) => updateField('additional_image_credits', e.target.value)}
                placeholder="© Photographer Name"
                rows={3}
              />
            </div>
            <div className="form-group">
              <label htmlFor="form-additional-image-sexes">Additional Image Sex (one per line)</label>
              <textarea
                id="form-additional-image-sexes"
                className="form-control"
                value={formData.additional_image_sexes || ''}
                onChange={(e) => updateField('additional_image_sexes', e.target.value)}
                placeholder="male&#10;female"
                rows={3}
              />
              <small style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                Match line-by-line: male, female, or both.
              </small>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Upload Featured Image File</label>
              <input type="file" className="form-control" accept="image/*" onChange={handleFeaturedFileChange} />
              <small style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                {pendingImages.featured ? `Selected: ${pendingImages.featured.name}` : 'Optional. Uploaded on save.'}
              </small>
            </div>
            <div className="form-group">
              <label>Upload Additional Image Files</label>
              <input type="file" className="form-control" accept="image/*" multiple onChange={handleAdditionalFilesChange} />
              <small style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                {pendingImages.additional.length > 0 ? `${pendingImages.additional.length} file(s) selected` : 'Optional gallery images.'}
              </small>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="form-video-url">Video URL</label>
              <input
                id="form-video-url"
                type="url"
                className="form-control"
                value={formData.video_url || ''}
                onChange={(e) => updateField('video_url', e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or .mp4/.webm"
              />
            </div>
            <div className="form-group">
              <label htmlFor="form-audio-url">Animal Sound / Audio URL</label>
              <input
                id="form-audio-url"
                type="url"
                className="form-control"
                value={formData.audio_url || ''}
                onChange={(e) => updateField('audio_url', e.target.value)}
                placeholder="https://xeno-canto.org/... or .mp3/.ogg"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="form-audio-credit">Audio Credit / Call Type</label>
            <input
              id="form-audio-credit"
              className="form-control"
              value={formData.audio_credit || ''}
              onChange={(e) => updateField('audio_credit', e.target.value)}
              placeholder="e.g. Song · Recordist · Xeno-canto"
            />
          </div>

          {/* Taxonomy section */}
          <div style={{
            borderTop: '1px solid var(--border-color)',
            paddingTop: '18px',
            marginTop: '12px',
            marginBottom: '16px',
          }}>
            <label style={{
              display: 'block', fontWeight: 700, fontSize: '14px',
              marginBottom: '14px', color: 'var(--text-primary)',
            }}>
              Taxonomy
            </label>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="form-kingdom">Kingdom</label>
                <input id="form-kingdom" className="form-control" value={formData.taxonomy.kingdom} onChange={(e) => updateTaxonomy('kingdom', e.target.value)} placeholder="e.g. Animalia" />
              </div>
              <div className="form-group">
                <label htmlFor="form-phylum">Phylum</label>
                <input id="form-phylum" className="form-control" value={formData.taxonomy.phylum} onChange={(e) => updateTaxonomy('phylum', e.target.value)} placeholder="e.g. Chordata" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="form-class">Class</label>
                <input id="form-class" className="form-control" value={formData.taxonomy.class} onChange={(e) => updateTaxonomy('class', e.target.value)} placeholder="e.g. Mammalia" />
              </div>
              <div className="form-group">
                <label htmlFor="form-order">Order</label>
                <input id="form-order" className="form-control" value={formData.taxonomy.order} onChange={(e) => updateTaxonomy('order', e.target.value)} placeholder="e.g. Carnivora" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="form-family">Family</label>
                <input id="form-family" className="form-control" value={formData.taxonomy.family} onChange={(e) => updateTaxonomy('family', e.target.value)} placeholder="e.g. Felidae" />
              </div>
              <div className="form-group">
                <label htmlFor="form-genus">Genus</label>
                <input id="form-genus" className="form-control" value={formData.taxonomy.genus} onChange={(e) => updateTaxonomy('genus', e.target.value)} placeholder="e.g. Panthera" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="form-taxonomic-authority">Taxonomic Authority</label>
                <input id="form-taxonomic-authority" className="form-control" value={formData.taxonomy.taxonomic_authority} onChange={(e) => updateTaxonomy('taxonomic_authority', e.target.value)} placeholder="e.g. Hodgson" />
              </div>
              <div className="form-group">
                <label htmlFor="form-authority-year">Authority Year</label>
                <input id="form-authority-year" className="form-control" type="number" min="1000" max="2100" value={formData.taxonomy.authority_year} onChange={(e) => updateTaxonomy('authority_year', e.target.value)} placeholder="e.g. 1845" />
              </div>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="form-coords">Location Coordinates (JSON)</label>
            <textarea
              id="form-coords"
              className="form-control"
              value={coordsText}
              onChange={(e) => updateCoords(e.target.value)}
              placeholder={`[{"lat": 21.9497, "lng": 89.1833, "label": "Sundarbans"}]`}
              style={{ fontFamily: 'monospace', fontSize: '12px', minHeight: '80px' }}
            />
            <small style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
              Array of {'{lat, lng, label}'} objects for Leaflet map markers.
            </small>
          </div>

          <div className="form-group">
            <label htmlFor="form-status">Publication Status</label>
            <select
              id="form-status"
              className="form-control"
              value={formData.status}
              onChange={(e) => updateField('status', e.target.value)}
            >
              <option value="draft">Draft</option>
              <option value="pending_review">Pending Review</option>
              <option value="published">Published</option>
            </select>
            <small style={{ color: 'var(--text-muted)', fontSize: '11px', display: 'block', marginTop: '4px' }}>
              Only Published species appear on the public site.
            </small>
          </div>
        </div>

        {/* Sticky Modal Footer */}
        <div style={{
          padding: '14px 22px',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '10px',
          background: 'var(--bg-card)',
          flexShrink: 0,
        }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" id="btn-save-species" onClick={onSave}>
            {editingId ? 'Save Changes' : 'Create Species'}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

// ============================================================
//  SHARED UI COMPONENTS
// ============================================================

function StatusBadge({ status }) {
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '4px 10px',
      borderRadius: '50px',
      fontSize: '11px',
      fontWeight: 700,
      color: STATUS_COLORS[status] || '#666',
      background: `${STATUS_COLORS[status] || '#666'}14`,
      border: `1px solid ${STATUS_COLORS[status] || '#666'}33`,
      textTransform: 'capitalize',
      whiteSpace: 'nowrap',
    }}>
      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: STATUS_COLORS[status] }} />
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function Toast({ message, type }) {
  return (
    <div style={{
      position: 'fixed',
      bottom: '28px',
      right: '28px',
      padding: '14px 24px',
      background: type === 'error' ? '#dc3545' : 'var(--accent-primary)',
      color: 'white',
      borderRadius: 'var(--radius-sm)',
      fontSize: '14px',
      fontWeight: 600,
      boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
      zIndex: 3000,
      animation: 'fadeInUp 0.3s ease',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    }}>
      {message}
    </div>
  );
}
