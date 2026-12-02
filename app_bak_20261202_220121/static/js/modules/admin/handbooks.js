import { fetchAPI } from '../api.js';
import { safeOpenModal, safeCloseModal } from './modal-utils.js';

export function openAddHandbookModal() {
    if (document.getElementById('mDocTitle')) document.getElementById('mDocTitle').value = '';
    if (document.getElementById('mDocCategory')) document.getElementById('mDocCategory').value = 'Handbook';
    if (document.getElementById('mDocFile')) document.getElementById('mDocFile').value = '';
    if (document.getElementById('mDocUrl')) document.getElementById('mDocUrl').value = '';
    if (document.getElementById('mDocDesc')) document.getElementById('mDocDesc').value = '';
    safeOpenModal('addHandbookModal');
}

export function closeAddHandbookModal() {
    safeCloseModal('addHandbookModal');
}

export async function handleAddHandbookSubmit(e) {
    if (e) e.preventDefault();

    const title = document.getElementById('mDocTitle').value.trim();
    const category = document.getElementById('mDocCategory').value;
    const fileInput = document.getElementById('mDocFile');
    const urlInput = document.getElementById('mDocUrl').value.trim();
    const description = document.getElementById('mDocDesc').value.trim();

    if (!fileInput.files[0] && !urlInput) {
        return alert("Silakan unggah dokumen berkas ATAU isi File URL / Link Drive!");
    }

    const formData = new FormData();
    formData.append('title', title);
    formData.append('category', category);
    formData.append('description', description);
    formData.append('file_url', urlInput);

    if (fileInput.files[0]) {
        formData.append('file', fileInput.files[0]);
    }

    try {
        const res = await fetchAPI('/admin/handbooks', {
            method: 'POST',
            body: formData
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || "Gagal menyimpan dokumen");

        alert("Handbook reference berhasil ditambahkan!");
        closeAddHandbookModal();
        await loadHandbooks();
    } catch (err) {
        alert("Error: " + err.message);
    }
}

export async function loadHandbooks() {
    try {
        let res = await fetchAPI('/handbooks');
        if (!res || !res.ok) {
            res = await fetchAPI('/admin/handbooks');
        }
        if (!res || !res.ok) return;

        const list = await res.json();

        const adminContainer = document.getElementById('evaluatorHandbookList');
        if (adminContainer) {
            if (!Array.isArray(list) || list.length === 0) {
                adminContainer.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">Belum ada dokumen handbook / reference yang di-upload.</div>`;
            } else {
                adminContainer.innerHTML = list.map(doc => `
                    <div class="flex items-center justify-between bg-slate-50 p-4 border border-slate-200 rounded-xl hover:bg-white transition">
                        <div class="space-y-1">
                            <div class="flex items-center space-x-2">
                                <span class="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded uppercase">${doc.category || 'Handbook'}</span>
                                <h5 class="text-xs font-bold text-slate-800">${doc.title}</h5>
                            </div>
                            ${doc.description ? `<p class="text-xs text-slate-500">${doc.description}</p>` : ''}
                            <a href="${doc.file_url}" target="_blank" class="text-xs text-jci-blue hover:underline inline-flex items-center gap-1 font-semibold">
                                <i class="fa-solid fa-arrow-up-right-from-square"></i> Open / Download Document
                            </a>
                        </div>
                        <button type="button" onclick="handleDeleteHandbook('${doc.id}')" class="text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 p-2 rounded-lg transition cursor-pointer" title="Delete Document">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                `).join('');
            }
        }

        renderPublicReferenceTab(list);
    } catch (err) {
        console.error("Gagal load handbooks:", err);
    }
}

export function renderPublicReferenceTab(list = []) {
    const refContainer = document.getElementById('referenceHandbookList') 
        || document.getElementById('referenceListContainer') 
        || document.getElementById('publicHandbookList');
    if (!refContainer) return;

    if (!Array.isArray(list) || list.length === 0) {
        refContainer.innerHTML = `<div class="col-span-full p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">Belum ada dokumen referensi resmi yang diunggah oleh National Admin.</div>`;
        return;
    }

    refContainer.innerHTML = list.map(doc => {
        let badgeColor = 'bg-blue-50 text-jci-blue border-blue-200';
        if (doc.category === 'Template') badgeColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
        else if (doc.category === 'Policy') badgeColor = 'bg-amber-50 text-amber-700 border-amber-200';

        const uploadDate = doc.uploaded_at
            ? new Date(doc.uploaded_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
            : '';

        return `
            <div class="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-jci-blue/50 hover:shadow-sm transition flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div class="space-y-1">
                    <div class="flex items-center gap-2">
                        <span class="px-2.5 py-0.5 text-[10px] font-extrabold uppercase rounded-md border ${badgeColor}">
                            ${doc.category || 'Handbook'}
                        </span>
                        ${uploadDate ? `<span class="text-[11px] text-slate-400"><i class="fa-regular fa-calendar mr-1"></i>${uploadDate}</span>` : ''}
                    </div>
                    <h4 class="font-extrabold text-slate-900 text-sm pt-0.5">${doc.title}</h4>
                    ${doc.description ? `<p class="text-xs text-slate-500">${doc.description}</p>` : ''}
                </div>
                <div class="shrink-0">
                    <a href="${doc.file_url}" target="_blank" download class="px-4 py-2 bg-jci-blue hover:bg-jci-navy text-white font-bold text-xs rounded-xl transition inline-flex items-center gap-2 shadow-xs">
                        <i class="fa-solid fa-download"></i> Download / View
                    </a>
                </div>
            </div>
        `;
    }).join('');
}

export async function handleDeleteHandbook(docId) {
    if (!confirm("Apakah Anda yakin ingin menghapus dokumen reference ini?")) return;

    const endpointsToTry = [
        `/admin/handbooks/${encodeURIComponent(docId)}`,
        `/handbooks/${encodeURIComponent(docId)}`
    ];

    let deleted = false;
    let lastErr = "Gagal menghapus dokumen";

    for (const url of endpointsToTry) {
        try {
            const res = await fetchAPI(url, { method: 'DELETE' });
            if (res && res.ok) {
                const result = await res.json().catch(() => ({}));
                alert(result.message || "Dokumen berhasil dihapus!");
                await loadHandbooks();
                deleted = true;
                break;
            } else if (res && res.status !== 404 && res.status !== 405) {
                const errData = await res.json().catch(() => ({}));
                lastErr = errData.detail || errData.message || lastErr;
                break;
            }
        } catch (err) {
            console.warn(`Gagal delete ke ${url}:`, err);
        }
    }

    if (!deleted) {
        alert("Gagal menghapus dokumen: " + lastErr);
    }
}

export function openMultiUploadHandbookModal() {
    document.getElementById('multiUploadHandbookModal')?.classList.remove('hidden');
}

export async function handleMultiUploadHandbook(e) {
    if (e) e.preventDefault();
    const fileInput = document.getElementById('multiHbFilesInput');
    const category = document.getElementById('multiHbCategory')?.value || 'Handbook';
    const description = document.getElementById('multiHbDesc')?.value || '';
    const btn = document.getElementById('btnSubmitMultiHb');

    if (!fileInput || !fileInput.files.length) return;

    const formData = new FormData();
    formData.append('category', category);
    formData.append('description', description);
    for (let i = 0; i < fileInput.files.length; i++) {
        formData.append('files', fileInput.files[i]);
    }

    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengunggah...'; }

    try {
        const res = await fetchAPI('/admin/handbooks/multi-upload', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal upload');

        alert(data.message);
        fileInput.value = '';
        document.getElementById('multiUploadHandbookModal')?.classList.add('hidden');
        if (typeof loadHandbooks === 'function') await loadHandbooks();
    } catch (err) {
        alert('Error: ' + err.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-upload"></i> Upload Semua File'; }
    }
}

window.openMultiUploadHandbookModal = openMultiUploadHandbookModal;
window.handleMultiUploadHandbook = handleMultiUploadHandbook;