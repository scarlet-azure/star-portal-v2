import { fetchAPI } from '../api.js';
import { state, isNvpRole } from '../auth.js';
import { adminStore } from './store.js';
import { safeOpenModal, safeCloseModal } from './modal-utils.js';

let selectedNvpFilter = 'ALL'; // ALL, UNASSIGNED, atau email/nama NVP
let availableNvpsCache = [];

export function setNvpRosterFilter(val) {
    selectedNvpFilter = val;
    renderChapterRosterTable();
}

async function fetchAvailableNvps() {
    try {
        const res = await fetchAPI('/chapters/nvps');
        if (res && res.ok) {
            const data = await res.json();
            availableNvpsCache = Array.isArray(data) ? data : [];
        }
    } catch (e) {
        console.warn('Gagal mengambil daftar NVP:', e);
    }
    return availableNvpsCache;
}

function populateNvpSelectElement(elementId, selectedValue = '') {
    let el = document.getElementById(elementId);
    if (!el) return;

    // Jika di HTML masih berupa <input type="text">, ubah otomatis menjadi <select>
    if (el.tagName !== 'SELECT') {
        const selectEl = document.createElement('select');
        selectEl.id = el.id;
        selectEl.name = el.name || el.id;
        selectEl.className = el.className || 'w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800';
        el.replaceWith(selectEl);
        el = selectEl;
    }

    const cleanSelected = (selectedValue || '').trim().toLowerCase();

    const optionsHtml = [
        `<option value="Unassigned" data-user-id="">-- Unassigned --</option>`,
        ...availableNvpsCache.map(nvp => {
            const isMatch = cleanSelected && (
                nvp.full_name.trim().toLowerCase() === cleanSelected ||
                nvp.email.trim().toLowerCase() === cleanSelected
            );
            const statusTag = nvp.is_approved ? '' : ' [Pending Approval]';
            return `<option value="${nvp.full_name}" data-user-id="${nvp.id}" ${isMatch ? 'selected' : ''}>
                ${nvp.full_name} (${nvp.email})${statusTag}
            </option>`;
        })
    ];

    // Jika sebelumnya tersimpan nama NVP manual yang belum ada di tabel users, tetap tampilkan agar tidak hilang
    if (
        selectedValue &&
        selectedValue !== 'Unassigned' &&
        !availableNvpsCache.some(n => n.full_name.trim().toLowerCase() === cleanSelected)
    ) {
        optionsHtml.push(`<option value="${selectedValue}" data-user-id="" selected>${selectedValue} (Manual)</option>`);
    }

    el.innerHTML = optionsHtml.join('');
}

export async function openAddChapterModal() {
    await fetchAvailableNvps();

    const nameEl = document.getElementById('mChapterName');
    if (nameEl) nameEl.value = '';
    populateNvpSelectElement('mNvpName', 'Unassigned');

    const modalTitle = document.querySelector('#addChapterModal h3') || document.querySelector('#addChapterModal .modal-title');
    if (modalTitle) {
        modalTitle.innerHTML = '<i class="fa-solid fa-square-plus text-jci-blue mr-2"></i>Add New Local Chapter';
    }

    safeOpenModal('addChapterModal');
}

export function closeAddChapterModal() {
    safeCloseModal('addChapterModal');
}

export async function handleAddChapterForm(e) {
    if (e) e.preventDefault();
    const nameEl = document.getElementById('mChapterName');
    const nvpEl = document.getElementById('mNvpName');
    const name = nameEl ? nameEl.value.trim() : '';
    const nvp = nvpEl ? nvpEl.value.trim() : 'Unassigned';
    const nvpUserId = nvpEl?.selectedOptions?.[0]?.dataset?.userId || null;

    if (!name) return alert("Silakan masukkan nama Chapter baru!");

    const payload = {
        name: name,
        chapter_name: name,
        nvp_name: nvp || "Unassigned",
        nvp_user_id: nvpUserId ? parseInt(nvpUserId) : null
    };

    const endpointsToTry = [
        { url: '/chapters', method: 'POST' },
        { url: '/chapters/', method: 'POST' },
        { url: '/admin/chapters', method: 'POST' }
    ];

    let success = false;
    let lastErrorMessage = "Method Not Allowed";

    for (const ep of endpointsToTry) {
        try {
            const res = await fetchAPI(ep.url, {
                method: ep.method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res && res.ok) {
                const result = await res.json();
                alert(result.message || "Local Chapter berhasil ditambahkan!");
                closeAddChapterModal();

                await loadChapters();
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
        alert("Gagal menambah chapter: " + lastErrorMessage);
    }
}

export async function openEditChapterModal(chapName) {
    const chap = adminStore.chapters.find(c => c.name === chapName);
    if (!chap) return alert("Data Chapter tidak ditemukan!");

    await fetchAvailableNvps();

    const oldNameEl = document.getElementById('mEditChapterOldName');
    const nameEl = document.getElementById('mEditChapterName');
    const picEmailEl = document.getElementById('mEditPicEmail');

    if (oldNameEl) oldNameEl.value = chap.name;
    if (nameEl) nameEl.value = chap.name;
    populateNvpSelectElement('mEditNvpName', chap.nvp_name || 'Unassigned');
    if (picEmailEl) picEmailEl.value = chap.pic_email || '';

    safeOpenModal('editChapterModal');
}

export function closeEditChapterModal() {
    safeCloseModal('editChapterModal');
}

export async function handleEditChapterFormSubmit(e) {
    if (e) e.preventDefault();
    const oldName = document.getElementById('mEditChapterOldName').value;
    const newName = document.getElementById('mEditChapterName').value.trim();
    const nvpEl = document.getElementById('mEditNvpName');
    const nvpName = nvpEl ? nvpEl.value.trim() : 'Unassigned';
    const nvpUserId = nvpEl?.selectedOptions?.[0]?.dataset?.userId || null;
    const picEmail = document.getElementById('mEditPicEmail') ? document.getElementById('mEditPicEmail').value.trim() : '';

    if (!newName) return alert("Nama Chapter tidak boleh kosong!");

    const payload = {
        name: newName,
        chapter_name: newName,
        nvp_name: nvpName || "Unassigned",
        nvp_user_id: nvpUserId ? parseInt(nvpUserId) : null,
        pic_email: picEmail || ""
    };

    const endpointsToTry = [
        { url: `/chapters/${encodeURIComponent(oldName)}`, method: 'PUT' },
        { url: `/chapters/${encodeURIComponent(oldName)}/`, method: 'PUT' },
        { url: `/admin/chapters/${encodeURIComponent(oldName)}`, method: 'PUT' }
    ];

    let success = false;
    let lastErrorMessage = "Gagal memperbarui chapter";

    for (const ep of endpointsToTry) {
        try {
            const res = await fetchAPI(ep.url, {
                method: ep.method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res && res.ok) {
                const result = await res.json();
                alert(result.message || "Data Chapter berhasil diperbarui!");
                closeEditChapterModal();

                await loadChapters();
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
        alert("Gagal memperbarui chapter: " + lastErrorMessage);
    }
}

export async function loadChapters() {
    try {
        const [res] = await Promise.all([
            fetchAPI('/chapters'),
            fetchAvailableNvps()
        ]);
        if (!res || !res.ok) {
            console.error("Gagal mengambil data /chapters:", res ? res.status : "No response");
            return;
        }

        const data = await res.json();
        adminStore.chapters = Array.isArray(data) ? data : [];

        const selectTop = document.getElementById('chapterSelect');
        const selectEval = document.getElementById('evalChapterSelect');
        const selectReg = document.getElementById('lRegChapterSelect');

        let visibleChapters = adminStore.chapters;
        if (typeof isNvpRole === 'function' && isNvpRole() && Array.isArray(state.assignedChapters) && state.assignedChapters.length > 0) {
            const allowedSet = state.assignedChapters.map(n => n.replace(/^JCI\s+/i, '').trim().toLowerCase());
            visibleChapters = adminStore.chapters.filter(c => allowedSet.includes(c.name.replace(/^JCI\s+/i, '').trim().toLowerCase()));
        }

        const topOptionsHtml = visibleChapters.map(c => `
            <option value="${c.name}" class="text-slate-900" ${c.name === state.currentChapter ? 'selected' : ''}>
                ${c.name}
            </option>
        `).join('');

        const allOptionsHtml = adminStore.chapters.map(c => `
            <option value="${c.name}" class="text-slate-900" ${c.name === state.currentChapter ? 'selected' : ''}>
                ${c.name}
            </option>
        `).join('');

        if (selectTop) selectTop.innerHTML = topOptionsHtml;
        if (selectEval) selectEval.innerHTML = allOptionsHtml;
        if (selectReg) selectReg.innerHTML = allOptionsHtml;

        renderChapterRosterTable();
    } catch (err) {
        console.error("Gagal load chapters:", err);
    }
}

export function renderChapterRosterTable() {
    const evalChapterBadgeList = document.getElementById('evaluatorChapterList');
    if (!evalChapterBadgeList) return;

    if (adminStore.chapters.length === 0) {
        evalChapterBadgeList.innerHTML = `
            <div class="w-full p-8 text-center text-slate-400 italic bg-white rounded-2xl border border-slate-200 mt-4 shadow-2xs">
                <i class="fa-solid fa-building-circle-exclamation text-2xl mb-2 text-slate-300 block"></i>
                Belum ada Local Chapter yang terdaftar. Klik tombol <strong>+ Add Chapter</strong> di atas untuk menambahkan.
            </div>`;
        return;
    }

    // Gabungkan daftar NVP dari tabel users & assignment chapter
    const nvpMap = new Map();
    availableNvpsCache.forEach(u => {
        const key = u.email || u.full_name;
        nvpMap.set(key, { key, name: u.full_name, email: u.email, chapters: [] });
    });

    adminStore.chapters.forEach(c => {
        const list = Array.isArray(c.assigned_nvps) && c.assigned_nvps.length
            ? c.assigned_nvps
            : (c.nvp_name && c.nvp_name !== 'Unassigned' ? [{ name: c.nvp_name, email: c.nvp_email || '' }] : []);

        list.forEach(nvp => {
            const matchedUser = availableNvpsCache.find(u =>
                u.full_name.trim().toLowerCase() === nvp.name.trim().toLowerCase() ||
                (nvp.email && u.email.trim().toLowerCase() === nvp.email.trim().toLowerCase())
            );
            const key = matchedUser ? matchedUser.email : (nvp.email || nvp.name);
            const emailVal = matchedUser ? matchedUser.email : (nvp.email || '');

            if (!nvpMap.has(key)) {
                nvpMap.set(key, { key, name: nvp.name, email: emailVal, chapters: [] });
            }
            if (!nvpMap.get(key).chapters.includes(c.name)) {
                nvpMap.get(key).chapters.push(c.name);
            }
        });
    });

    const nvpOptionsHtml = Array.from(nvpMap.values()).map(n => `
        <option value="${n.key}" ${selectedNvpFilter === n.key ? 'selected' : ''}>
            👤 ${n.name} ${n.email ? `(${n.email})` : ''} — ${n.chapters.length} Chapter
        </option>
    `).join('');

    const activeNvpInfo = nvpMap.get(selectedNvpFilter);
    const unassignedCount = adminStore.chapters.filter(c => !c.nvp_name || c.nvp_name === 'Unassigned').length;

    const filteredChapters = adminStore.chapters.filter(c => {
        if (selectedNvpFilter === 'ALL') return true;
        if (selectedNvpFilter === 'UNASSIGNED') return !c.nvp_name || c.nvp_name === 'Unassigned';

        const list = Array.isArray(c.assigned_nvps) && c.assigned_nvps.length
            ? c.assigned_nvps
            : (c.nvp_name && c.nvp_name !== 'Unassigned' ? [{ name: c.nvp_name, email: c.nvp_email || '' }] : []);
        return list.some(n => {
            const matchedUser = availableNvpsCache.find(u => u.full_name.trim().toLowerCase() === n.name.trim().toLowerCase());
            const key = matchedUser ? matchedUser.email : (n.email || n.name);
            return key === selectedNvpFilter;
        });
    });

    const rowsHtml = filteredChapters.map(c => {
        const pendingNum = Number(c.pending_reviews || 0);
        const list = Array.isArray(c.assigned_nvps) && c.assigned_nvps.length
            ? c.assigned_nvps
            : (c.nvp_name && c.nvp_name !== 'Unassigned' ? [{ name: c.nvp_name, email: c.nvp_email || '' }] : []);

        const nvpHtml = list.length > 0
            ? list.map(nvp => {
                const matchedUser = availableNvpsCache.find(u => u.full_name.trim().toLowerCase() === nvp.name.trim().toLowerCase());
                const emailDisplay = matchedUser ? matchedUser.email : (nvp.email || '');
                const filterKey = (emailDisplay || nvp.name).replace(/'/g, "\\'");

                return `
                    <div class="inline-flex flex-col items-start">
                        <button type="button" onclick="setNvpRosterFilter('${filterKey}')" title="Klik untuk filter chapter milik NVP ini"
                            class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg border border-indigo-200 font-bold text-xs cursor-pointer transition">
                            <i class="fa-solid fa-user-tie text-[10px]"></i> ${nvp.name}
                        </button>
                        ${emailDisplay ? `<span class="text-[11px] text-slate-500 mt-0.5 pl-1 font-medium">${emailDisplay}</span>` : ''}
                    </div>
                `;
            }).join('<div class="mt-1"></div>')
            : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg border border-blue-100 font-bold text-xs">
                   <i class="fa-solid fa-user-tie text-[10px]"></i> Unassigned
               </span>`;

        return `
            <tr class="border-b border-slate-100 hover:bg-slate-50/80 transition-colors">
                <td class="px-4 py-3.5 text-left font-bold text-slate-800 whitespace-nowrap">${c.name || '-'}</td>
                <td class="px-4 py-3.5 text-left text-slate-700 whitespace-nowrap">${nvpHtml}</td>
                <td class="px-4 py-3.5 text-left text-slate-600 whitespace-nowrap font-medium">${c.pic_email || '-'}</td>
                <td class="px-4 py-3.5 text-center whitespace-nowrap">
                    <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                        ${c.total_score ?? 0} pts
                    </span>
                </td>
                <td class="px-4 py-3.5 text-center whitespace-nowrap">
                    ${pendingNum > 0
                        ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">${pendingNum} Pending</span>`
                        : `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-500">0</span>`}
                </td>
                <td class="px-4 py-3.5 text-right whitespace-nowrap space-x-1">
                    <button onclick="openEditChapterModal('${c.name}')" class="text-jci-blue hover:text-jci-navy p-1.5 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer" title="Edit Chapter">
                        <i class="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button onclick="handleDeleteChapter('${c.name}')" class="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer" title="Delete Chapter">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    evalChapterBadgeList.innerHTML = `
        <div class="mt-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="flex flex-wrap items-center gap-2">
                <span class="font-extrabold text-slate-700"><i class="fa-solid fa-filter text-jci-blue mr-1"></i> Filter NVP:</span>
                <select onchange="setNvpRosterFilter(this.value)"
                    class="p-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 cursor-pointer min-w-[260px]">
                    <option value="ALL" ${selectedNvpFilter === 'ALL' ? 'selected' : ''}>Semua Chapter (${adminStore.chapters.length})</option>
                    <option value="UNASSIGNED" ${selectedNvpFilter === 'UNASSIGNED' ? 'selected' : ''}>⚠️ Unassigned NVP (${unassignedCount})</option>
                    ${nvpOptionsHtml}
                </select>
                ${selectedNvpFilter !== 'ALL' ? `
                    <button type="button" onclick="setNvpRosterFilter('ALL')"
                        class="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 font-bold rounded-xl cursor-pointer">
                        Reset
                    </button>
                ` : ''}
            </div>
            ${activeNvpInfo ? `
                <div class="text-[11px] text-indigo-900 bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-xl font-semibold">
                    <strong>${activeNvpInfo.name}</strong> (${activeNvpInfo.email || '-'}) membina:
                    <span class="font-extrabold">${activeNvpInfo.chapters.length ? activeNvpInfo.chapters.join(', ') : 'Belum ada chapter'}</span>
                </div>
            ` : ''}
        </div>

        <div class="w-full block overflow-x-auto border border-slate-200 rounded-2xl shadow-2xs bg-white mt-3">
            <table class="w-full text-sm border-collapse">
                <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-600 border-b border-slate-200">
                    <tr>
                        <th class="px-4 py-3 text-left">Local Chapter Name</th>
                        <th class="px-4 py-3 text-left">Assigned NVP</th>
                        <th class="px-4 py-3 text-left">Email PIC</th>
                        <th class="px-4 py-3 text-center">Score</th>
                        <th class="px-4 py-3 text-center">Pending Review</th>
                        <th class="px-4 py-3 text-right">Action</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    ${rowsHtml || `<tr><td colspan="6" class="px-4 py-6 text-center text-xs text-slate-400">Tidak ada chapter yang sesuai dengan filter NVP ini.</td></tr>`}
                </tbody>
            </table>
        </div>
    `;
}

export async function handleDeleteChapter(chapName) {
    if (!confirm(`Apakah Anda yakin ingin menghapus chapter "${chapName}"?`)) return;

    try {
        const res = await fetchAPI(`/chapters/${encodeURIComponent(chapName)}`, { method: 'DELETE' });
        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || "Gagal menghapus chapter");

        alert(result.message || "Chapter berhasil dihapus!");
        await loadChapters();
        if (typeof window.loadData === 'function') {
            await window.loadData();
        }
    } catch (err) {
        alert("Gagal menghapus chapter: " + err.message);
    }
}

window.setNvpRosterFilter = setNvpRosterFilter;
window.renderChapterRosterTable = renderChapterRosterTable;