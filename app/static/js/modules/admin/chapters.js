import { fetchAPI } from '../api.js';
import { state } from '../auth.js';
import { adminStore } from './store.js';
import { safeOpenModal, safeCloseModal } from './modal-utils.js';

export function openAddChapterModal() {
    const nameEl = document.getElementById('mChapterName');
    const nvpEl = document.getElementById('mNvpName');
    if (nameEl) nameEl.value = '';
    if (nvpEl) nvpEl.value = '';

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
    const nvp = nvpEl ? nvpEl.value.trim() : '';

    if (!name) return alert("Silakan masukkan nama Chapter baru!");

    const payload = { 
        name: name,
        chapter_name: name,
        nvp_name: nvp || "Unassigned" 
    };

    const endpointsToTry = [
        { url: '/chapters', method: 'POST' },
        { url: '/chapters/', method: 'POST' },
        { url: '/admin/chapters', method: 'POST' },
        { url: '/api/chapters', method: 'POST' }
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

export function openEditChapterModal(chapName) {
    const chap = adminStore.chapters.find(c => c.name === chapName);
    if (!chap) return alert("Data Chapter tidak ditemukan!");

    const oldNameEl = document.getElementById('mEditChapterOldName');
    const nameEl = document.getElementById('mEditChapterName');
    const nvpEl = document.getElementById('mEditNvpName');
    const picEmailEl = document.getElementById('mEditPicEmail');

    if (oldNameEl) oldNameEl.value = chap.name;
    if (nameEl) nameEl.value = chap.name;
    if (nvpEl) nvpEl.value = chap.nvp_name || '';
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
    const nvpName = document.getElementById('mEditNvpName').value.trim();
    const picEmail = document.getElementById('mEditPicEmail') ? document.getElementById('mEditPicEmail').value.trim() : '';

    if (!newName) return alert("Nama Chapter tidak boleh kosong!");

    const payload = {
        name: newName,
        chapter_name: newName,
        nvp_name: nvpName || "Unassigned",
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
        const res = await fetchAPI('/chapters');
        if (!res || !res.ok) {
            console.error("Gagal mengambil data /chapters:", res ? res.status : "No response");
            return;
        }

        const data = await res.json();
        adminStore.chapters = Array.isArray(data) ? data : [];

        const selectTop = document.getElementById('chapterSelect');
        const selectEval = document.getElementById('evalChapterSelect');
        const selectReg = document.getElementById('lRegChapterSelect');
        const evalChapterBadgeList = document.getElementById('evaluatorChapterList');

        const optionsHtml = adminStore.chapters.map(c => `
            <option value="${c.name}" class="text-slate-900" ${c.name === state.currentChapter ? 'selected' : ''}>
                ${c.name}
            </option>
        `).join('');

        if (selectTop) selectTop.innerHTML = optionsHtml;
        if (selectEval) selectEval.innerHTML = optionsHtml;
        if (selectReg) selectReg.innerHTML = optionsHtml;

        if (evalChapterBadgeList) {
            if (adminStore.chapters.length === 0) {
                evalChapterBadgeList.innerHTML = `
                    <div class="w-full p-8 text-center text-slate-400 italic bg-white rounded-2xl border border-slate-200 mt-4 shadow-2xs">
                        <i class="fa-solid fa-building-circle-exclamation text-2xl mb-2 text-slate-300 block"></i>
                        Belum ada Local Chapter yang terdaftar. Klik tombol <strong>+ Add Chapter</strong> di atas untuk menambahkan.
                    </div>`;
                return;
            }

            const rowsHtml = adminStore.chapters.map(c => `
                <tr class="border-b border-slate-100 hover:bg-slate-50/80 transition-colors">
                    <td class="px-4 py-3.5 text-left font-bold text-slate-800 whitespace-nowrap">${c.name || '-'}</td>
                    <td class="px-4 py-3.5 text-left text-slate-700 whitespace-nowrap">
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg border border-blue-100 font-bold text-xs">
                            <i class="fa-solid fa-user-tie text-[10px]"></i> ${c.nvp_name || 'Unassigned'}
                        </span>
                    </td>
                    <td class="px-4 py-3.5 text-left text-slate-600 whitespace-nowrap font-medium">${c.pic_email || '-'}</td>
                    <td class="px-4 py-3.5 text-center whitespace-nowrap">
                        <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                            ${c.total_score ?? 0} pts
                        </span>
                    </td>
                    <td class="px-4 py-3.5 text-center whitespace-nowrap">
                        ${(c.pending_reviews || 0) > 0 
                            ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">\${c.pending_reviews} Pending</span>` 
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
            `).join('');

            evalChapterBadgeList.innerHTML = `
                <div class="w-full block overflow-x-auto border border-slate-200 rounded-2xl shadow-2xs bg-white mt-4">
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
                            ${rowsHtml}
                        </tbody>
                    </table>
                </div>
            `;
        }
    } catch (err) {
        console.error("Gagal load chapters:", err);
    }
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