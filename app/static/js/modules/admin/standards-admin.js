import { fetchAPI } from '../api.js';
import { adminStore } from './store.js';
import { safeOpenModal, safeCloseModal } from './modal-utils.js';

export function renderAdminStandardsList(standardsData = []) {
    adminStore.standards = Array.isArray(standardsData) ? standardsData : [];
    const container = document.getElementById('evaluatorStandardsList') || document.getElementById('adminStandardsList');
    if (!container) return;

    if (adminStore.standards.length === 0) {
        container.innerHTML = '<p class="text-xs text-slate-400 p-4 border border-slate-200 rounded-xl bg-white text-center">Belum ada standar yang terdaftar.</p>';
        return;
    }

    const grouped = adminStore.standards.reduce((acc, std) => {
        let cat = std.star || std.star_category || std.category || 'OTHER';
        if (typeof cat === 'object' && cat !== null) cat = cat.value || cat.name || 'OTHER';
        cat = String(cat).toUpperCase();

        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(std);
        return acc;
    }, {});

    const categoryOrder = ['EFFICIENCY', 'NETWORK', 'EXPERIENCE', 'OUTREACH', 'IMPACT'];
    const allCategories = Array.from(new Set([...categoryOrder, ...Object.keys(grouped)]));

    container.innerHTML = allCategories.map(cat => {
        const list = grouped[cat];
        if (!list || list.length === 0) return '';

        const itemsHtml = list.map(std => {
            const stdId = std.id || std.standard_id || std.code;
            const stdName = std.name || std.title;
            const maxScore = std.max_score || std.weight || std.score || 10;
            return `
                <div class="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-xl hover:bg-white transition">
                    <div>
                        <span class="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">${stdId}</span>
                        <h5 class="text-xs font-bold text-slate-800 mt-1">${stdName} (${maxScore} pts)</h5>
                        <p class="text-[11px] text-slate-500 line-clamp-1">${std.purpose || std.description || '-'}</p>
                    </div>
                    <div class="flex items-center gap-2">
                        <button onclick="openStandardModalForEdit('${stdId}')" class="text-jci-blue hover:text-jci-navy bg-blue-50 px-2.5 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer" title="Edit Standard">
                            <i class="fa-solid fa-pen-to-square"></i> Edit
                        </button>
                        <button onclick="handleDeleteStandard('${stdId}')" class="text-rose-500 hover:text-rose-700 bg-rose-50 p-1.5 rounded-lg transition cursor-pointer" title="Delete Standard">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="space-y-2">
                <div class="flex items-center space-x-2 border-b border-slate-100 pb-1">
                    <span class="w-2.5 h-2.5 rounded-full bg-jci-blue"></span>
                    <h5 class="font-extrabold text-xs text-slate-700 uppercase tracking-wider">${cat} STAR</h5>
                    <span class="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-bold">${list.length} Items</span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${itemsHtml}</div>
            </div>
        `;
    }).join('');
}

export function openStandardModalForAdd() {
    if (document.getElementById('sFormMode')) document.getElementById('sFormMode').value = 'add';
    if (document.getElementById('stdModalTitle')) document.getElementById('stdModalTitle').textContent = 'Add New Standard';
    if (document.getElementById('sId')) {
        document.getElementById('sId').value = '';
        document.getElementById('sId').disabled = false;
    }
    if (document.getElementById('sName')) document.getElementById('sName').value = '';
    if (document.getElementById('sStar')) document.getElementById('sStar').value = 'EFFICIENCY';
    if (document.getElementById('sPurpose')) document.getElementById('sPurpose').value = '';
    if (document.getElementById('sScore')) document.getElementById('sScore').value = '10';
    if (document.getElementById('sDeadline')) document.getElementById('sDeadline').value = '2026-12-31';

    safeOpenModal('standardModal');
}

export function openStandardModalForEdit(stdId, standardsData = []) {
    const sourceList = (Array.isArray(standardsData) && standardsData.length > 0) ? standardsData : adminStore.standards;
    const std = sourceList.find(s => String(s.id || s.standard_id || s.code) === String(stdId));
    if (!std) return alert("Data Standar tidak ditemukan!");

    if (document.getElementById('sFormMode')) document.getElementById('sFormMode').value = 'edit';
    if (document.getElementById('stdModalTitle')) document.getElementById('stdModalTitle').textContent = `Edit Standard: ${stdId}`;
    if (document.getElementById('sId')) {
        document.getElementById('sId').value = stdId;
        document.getElementById('sId').disabled = true;
    }
    if (document.getElementById('sName')) document.getElementById('sName').value = std.name || std.title || '';
    if (document.getElementById('sStar')) document.getElementById('sStar').value = String(std.star || std.star_category || std.category || 'EFFICIENCY').toUpperCase();
    if (document.getElementById('sPurpose')) document.getElementById('sPurpose').value = std.purpose || std.description || '';
    if (document.getElementById('sScore')) document.getElementById('sScore').value = std.max_score || std.weight || std.score || 10;
    if (document.getElementById('sDeadline')) document.getElementById('sDeadline').value = std.deadline ? String(std.deadline).substring(0, 10) : '2026-12-31';

    safeOpenModal('standardModal');
}

export function closeStandardModal() {
    safeCloseModal('standardModal');
}

export async function handleStandardFormSubmit(e) {
    if (e) e.preventDefault();

    const mode = document.getElementById('sFormMode') ? document.getElementById('sFormMode').value : 'add';
    const stdId = document.getElementById('sId') ? document.getElementById('sId').value.trim() : '';

    if (!stdId) return alert("Standard ID / Code wajib diisi!");

    const payload = {
        id: stdId,
        code: stdId,
        name: document.getElementById('sName') ? document.getElementById('sName').value.trim() : '',
        title: document.getElementById('sName') ? document.getElementById('sName').value.trim() : '',
        star: document.getElementById('sStar') ? document.getElementById('sStar').value : 'EFFICIENCY',
        star_category: document.getElementById('sStar') ? document.getElementById('sStar').value : 'EFFICIENCY',
        category: document.getElementById('sStar') ? document.getElementById('sStar').value : 'EFFICIENCY',
        purpose: document.getElementById('sPurpose') ? document.getElementById('sPurpose').value.trim() : '',
        description: document.getElementById('sPurpose') ? document.getElementById('sPurpose').value.trim() : '',
        requirement: document.getElementById('sPurpose') ? document.getElementById('sPurpose').value.trim() : '',
        evidence_guide: "Buku Panduan V1",
        max_score: parseInt((document.getElementById('sScore') ? document.getElementById('sScore').value : 10) || 10),
        weight: parseInt((document.getElementById('sScore') ? document.getElementById('sScore').value : 10) || 10),
        score: parseInt((document.getElementById('sScore') ? document.getElementById('sScore').value : 10) || 10),
        deadline: document.getElementById('sDeadline') ? document.getElementById('sDeadline').value : '2026-12-31'
    };

    const endpointsToTry = mode === 'edit' 
        ? [
            { url: `/standards/${encodeURIComponent(stdId)}`, method: 'PUT' },
            { url: `/standards/${encodeURIComponent(stdId)}/`, method: 'PUT' },
            { url: `/admin/standards/${encodeURIComponent(stdId)}`, method: 'PUT' }
          ]
        : [
            { url: '/standards', method: 'POST' },
            { url: '/standards/', method: 'POST' },
            { url: '/admin/standards', method: 'POST' },
            { url: '/api/standards', method: 'POST' }
          ];

    let success = false;
    let lastErrorMessage = "Gagal menyimpan standar. Periksa koneksi atau hak akses Admin.";

    for (const ep of endpointsToTry) {
        try {
            const res = await fetchAPI(ep.url, {
                method: ep.method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res && res.ok) {
                const result = await res.json();
                alert(result.message || "Standard berhasil disimpan!");
                closeStandardModal();
                if (typeof window.loadData === 'function') {
                    await window.loadData();
                }
                success = true;
                break;
            } else if (res && res.status !== 405 && res.status !== 404) {
                const errJson = await res.json();
                lastErrorMessage = errJson.detail || errJson.message || lastErrorMessage;
                break;
            }
        } catch (err) {
            console.warn(`Attempt failed for ${ep.url}:`, err);
        }
    }

    if (!success) {
        alert("Error: " + lastErrorMessage);
    }
}

export async function handleDeleteStandard(stdId) {
    if (!confirm(`HAPUS STANDAR?\nApakah Anda yakin ingin menghapus standar [${stdId}]?`)) return;

    const endpointsToTry = [
        { url: `/standards/${encodeURIComponent(stdId)}`, method: 'DELETE' },
        { url: `/standards/${encodeURIComponent(stdId)}/`, method: 'DELETE' },
        { url: `/admin/standards/${encodeURIComponent(stdId)}`, method: 'DELETE' },
        { url: `/admin/standards/${encodeURIComponent(stdId)}/`, method: 'DELETE' }
    ];

    let success = false;
    let lastError = "Gagal menghapus standar (Not Found)";

    for (const ep of endpointsToTry) {
        try {
            const res = await fetchAPI(ep.url, { method: ep.method });
            if (res && res.ok) {
                const result = await res.json();
                alert(result.message || "Standard berhasil dihapus!");
                if (typeof window.loadData === 'function') {
                    await window.loadData();
                }
                success = true;
                break;
            } else if (res && res.status !== 404 && res.status !== 405) {
                const errJson = await res.json();
                lastError = errJson.detail || errJson.message || lastError;
                break;
            }
        } catch (err) {
            console.warn(`Delete attempt failed for ${ep.url}:`, err);
        }
    }

    if (!success) {
        alert("Error: " + lastError);
    }
}