import { fetchAPI } from './api.js';

let allReferenceDocs = [];
let activeCategory = 'ALL';
let activeDocId = null;

// Ubah link Google Drive / Docs menjadi URL embeddable (/preview)
function normalizePreviewUrl(rawUrl) {
    if (!rawUrl) return { url: '', canEmbed: false, isExternal: false };

    const lower = rawUrl.toLowerCase();

    // Cek Google Drive file link: https://drive.google.com/file/d/FILE_ID/view...
    const driveMatch = rawUrl.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch && driveMatch[1]) {
        return {
            url: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
            canEmbed: true,
            isExternal: true
        };
    }

    // Cek Google Docs / Sheets / Slides
    if (/docs\.google\.com\/(document|spreadsheets|presentation)\/d\//i.test(rawUrl)) {
        const cleanUrl = rawUrl.replace(/\/(edit|view).*$/i, '/preview');
        return { url: cleanUrl, canEmbed: true, isExternal: true };
    }

    // Cek file arsip / word yang tidak dirender native oleh browser
    if (/\.(zip|rar|7z|doc|docx|xls|xlsx)(\?.*)?$/i.test(lower)) {
        return { url: rawUrl, canEmbed: false, isExternal: rawUrl.startsWith('http') };
    }

    // Default (PDF lokal / URL PDF eksternal)
    return { url: rawUrl, canEmbed: true, isExternal: rawUrl.startsWith('http') };
}

export async function loadReferenceDocuments() {
    const listEl = document.getElementById('referenceDocsList');
    if (!listEl) return;

    try {
        // Coba ambil dari endpoint handbooks yang sudah ada di backend
        const res = await fetchAPI('/handbooks');
        if (!res.ok) throw new Error('Gagal memuat dokumen');
        const data = await res.json();
        allReferenceDocs = Array.isArray(data) ? data : (data.items || data.handbooks || []);

        renderReferenceList();

        // Otomatis buka dokumen pertama jika belum ada yang dipilih
        if (allReferenceDocs.length > 0 && !activeDocId) {
            previewReferenceDoc(allReferenceDocs[0].id);
        }
    } catch (err) {
        listEl.innerHTML = `
            <div class="p-4 text-center text-xs text-rose-500 bg-rose-50 rounded-xl border border-rose-100">
                Gagal memuat daftar dokumen referensi.
            </div>
        `;
    }
}

export function setRefCategoryFilter(category) {
    activeCategory = category;

    document.querySelectorAll('.ref-cat-btn').forEach(btn => {
        if (btn.dataset.cat === category) {
            btn.classList.remove('bg-slate-100', 'text-slate-600', 'hover:bg-slate-200');
            btn.classList.add('bg-jci-blue', 'text-white');
        } else {
            btn.classList.remove('bg-jci-blue', 'text-white');
            btn.classList.add('bg-slate-100', 'text-slate-600', 'hover:bg-slate-200');
        }
    });

    renderReferenceList();
}

export function filterReferenceDocs() {
    renderReferenceList();
}

function renderReferenceList() {
    const listEl = document.getElementById('referenceDocsList');
    if (!listEl) return;

    const keyword = (document.getElementById('refSearchInput')?.value || '').trim().toLowerCase();

    const filtered = allReferenceDocs.filter(doc => {
        const matchCat = activeCategory === 'ALL' || (doc.category || '').toLowerCase() === activeCategory.toLowerCase();
        const matchText = !keyword ||
            (doc.title || '').toLowerCase().includes(keyword) ||
            (doc.description || '').toLowerCase().includes(keyword);
        return matchCat && matchText;
    });

    if (filtered.length === 0) {
        listEl.innerHTML = `
            <div class="text-center py-8 text-xs text-slate-400">
                Tidak ada dokumen yang sesuai filter.
            </div>
        `;
        return;
    }

    listEl.innerHTML = filtered.map(doc => {
        const isSelected = String(doc.id) === String(activeDocId);
        const fileUrl = doc.file_url || doc.url || '';
        const isPdf = fileUrl.toLowerCase().includes('.pdf') || fileUrl.includes('drive.google.com');
        const iconClass = isPdf ? 'fa-file-pdf text-rose-500' : 'fa-file-lines text-jci-blue';

        return `
            <button type="button" onclick="previewReferenceDoc('${doc.id}')"
                class="w-full text-left p-3 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                    isSelected
                        ? 'bg-blue-50/80 border-jci-blue shadow-2xs'
                        : 'bg-white border-slate-200/80 hover:bg-slate-50'
                }">
                <div class="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                    <i class="fa-solid ${iconClass} text-sm"></i>
                </div>
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            ${doc.category || 'Handbook'}
                        </span>
                    </div>
                    <h4 class="text-xs font-extrabold text-slate-800 mt-1 line-clamp-2">${doc.title}</h4>
                    ${doc.description ? `<p class="text-[11px] text-slate-500 mt-0.5 line-clamp-1">${doc.description}</p>` : ''}
                </div>
            </button>
        `;
    }).join('');
}

export function previewReferenceDoc(docId) {
    const doc = allReferenceDocs.find(d => String(d.id) === String(docId));
    if (!doc) return;

    activeDocId = doc.id;
    renderReferenceList();

    const rawUrl = doc.file_url || doc.url || '';
    const { url: embedUrl, canEmbed } = normalizePreviewUrl(rawUrl);

    const titleEl = document.getElementById('viewerDocTitle');
    const catEl = document.getElementById('viewerDocCategory');
    const actionsEl = document.getElementById('viewerActionButtons');
    const openTabBtn = document.getElementById('viewerOpenNewTabBtn');
    const downloadBtn = document.getElementById('viewerDownloadBtn');
    const emptyState = document.getElementById('viewerEmptyState');
    const iframe = document.getElementById('docViewerIframe');
    const fallback = document.getElementById('viewerUnsupportedFallback');
    const fallbackDlBtn = document.getElementById('viewerFallbackDownloadBtn');

    if (titleEl) titleEl.textContent = doc.title;
    if (catEl) catEl.textContent = doc.category || 'Document Preview';
    if (actionsEl) actionsEl.classList.remove('hidden');
    if (openTabBtn) openTabBtn.href = rawUrl;
    if (downloadBtn) downloadBtn.href = rawUrl;
    if (fallbackDlBtn) fallbackDlBtn.href = rawUrl;

    if (emptyState) emptyState.classList.add('hidden');

    if (canEmbed && embedUrl) {
        if (fallback) fallback.classList.add('hidden');
        if (iframe) {
            iframe.src = embedUrl;
            iframe.classList.remove('hidden');
        }
    } else {
        if (iframe) {
            iframe.src = '';
            iframe.classList.add('hidden');
        }
        if (fallback) fallback.classList.remove('hidden');
    }
}