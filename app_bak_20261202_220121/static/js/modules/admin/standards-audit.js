import { fetchAPI } from '../api.js';
import { adminStore } from './store.js';
import { safeOpenModal, safeCloseModal } from './modal-utils.js';

export function filterAuditStatus(filterType) {
    adminStore.currentAuditFilter = String(filterType).toUpperCase();

    document.querySelectorAll('.audit-filter-btn').forEach(btn => {
        const type = (btn.getAttribute('data-filter') || btn.textContent || '').trim().toUpperCase();
        if (type.includes(adminStore.currentAuditFilter) || adminStore.currentAuditFilter.includes(type)) {
            btn.className = "px-3.5 py-1.5 rounded-xl font-bold text-xs bg-jci-blue text-white shadow-xs transition cursor-pointer audit-filter-btn";
        } else {
            btn.className = "px-3.5 py-1.5 rounded-xl font-bold text-xs bg-slate-100 text-slate-600 hover:bg-slate-200 transition cursor-pointer audit-filter-btn";
        }
    });

    renderFilteredSubmissions();
}

export function renderEvaluatorPortal(chapterSubmissions = {}) {
    adminStore.submissions = Array.isArray(chapterSubmissions) 
        ? chapterSubmissions 
        : Object.values(chapterSubmissions);

    const pendingCount = adminStore.submissions.filter(s => {
        const st = (s.status || '').toLowerCase();
        return st === 'submitted' || st === 'pending' || st === 'pending review' || st === 'under review';
    }).length;

    const approvedCount = adminStore.submissions.filter(s => (s.status || '').toLowerCase() === 'approved').length;
    const revisionCount = adminStore.submissions.filter(s => (s.status || '').toLowerCase().includes('revision')).length;
    const rejectedCount = adminStore.submissions.filter(s => (s.status || '').toLowerCase().includes('reject')).length;

    const elPending = document.getElementById('auditCountPending');
    const elApproved = document.getElementById('auditCountApproved');
    const elRevision = document.getElementById('auditCountRevision');
    const elRejected = document.getElementById('auditCountRejected');

    if (elPending) elPending.textContent = pendingCount;
    if (elApproved) elApproved.textContent = approvedCount;
    if (elRevision) elRevision.textContent = revisionCount;
    if (elRejected) elRejected.textContent = rejectedCount;

    const auditBadge = document.getElementById('auditNotificationBadge');
    if (auditBadge) {
        if (pendingCount > 0) {
            auditBadge.textContent = `${pendingCount} New`;
            auditBadge.classList.remove('hidden');
        } else {
            auditBadge.classList.add('hidden');
        }
    }

    renderFilteredSubmissions();
}

export function renderFilteredSubmissions() {
    const container = document.getElementById('evaluatorSubmissionsList');
    if (!container) return;

    const currentFilter = adminStore.currentAuditFilter;
    let filtered = adminStore.submissions;

    if (currentFilter !== 'ALL') {
        filtered = adminStore.submissions.filter(s => {
            const st = (s.status || '').toLowerCase();
            if (currentFilter === 'PENDING') return st === 'submitted' || st === 'pending' || st === 'under review' || st === 'pending review';
            if (currentFilter === 'APPROVED') return st === 'approved';
            if (currentFilter === 'REVISION') return st.includes('revision');
            if (currentFilter === 'REJECTED') return st.includes('reject');
            return true;
        });
    }

    if (filtered.length === 0) {
        container.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">Tidak ada berkas submission yang cocok untuk kategori status ini.</div>`;
        return;
    }

    container.innerHTML = filtered.map(sub => {
        const stdId = sub.standard_id || sub.id || 'N/A';
        const subTitle = sub.title || sub.submission_title || stdId;
        const subDesc = sub.description || 'No description provided.';
        const subScore = sub.score_earned || sub.score || 0;
        const subStatus = sub.status || 'Pending';
        const evaluatorNotes = sub.evaluator_notes || sub.notes || '';
        const evidenceUrl = sub.url || sub.evidence_url || '';

        let badgeClass = 'bg-sky-100 text-sky-800 border-sky-300';
        if (subStatus.toUpperCase() === 'APPROVED') badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
        if (subStatus.toUpperCase().includes('REVISION')) badgeClass = 'bg-amber-100 text-amber-800 border-amber-300';
        if (subStatus.toUpperCase().includes('REJECT')) badgeClass = 'bg-rose-100 text-rose-800 border-rose-300';

        const notesHtml = evaluatorNotes ? `
            <div class="mt-2 p-2.5 ${subStatus.toUpperCase().includes('REJECT') ? 'text-rose-800 bg-rose-50 border-rose-200' : 'text-amber-800 bg-amber-50 border-amber-200'} border rounded-xl text-xs">
                <strong>Evaluator Notes:</strong> ${evaluatorNotes}
            </div>
        ` : '';

        const linkHtml = evidenceUrl ? `
            <p class="text-xs text-blue-600 mt-1">
                <a href="${evidenceUrl}" target="_blank" class="hover:underline font-bold inline-flex items-center gap-1">
                    <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i> ${evidenceUrl}
                </a>
            </p>
        ` : '';

        return `
            <div class="bg-white rounded-2xl border ${subStatus.toUpperCase().includes('REJECT') ? 'border-rose-200' : (subStatus.toUpperCase().includes('REVISION') ? 'border-amber-300 ring-2 ring-amber-100' : 'border-slate-200')} p-5 shadow-sm space-y-3">
                <div class="flex items-center justify-between">
                    <span class="px-3 py-1 rounded-lg bg-blue-50 text-jci-blue font-extrabold text-xs uppercase">${stdId}</span>
                    <span class="px-3 py-1 rounded-full text-xs font-bold border ${badgeClass}">${subStatus}</span>
                </div>

                <div>
                    <h4 class="font-extrabold text-slate-900 text-sm">${subTitle}</h4>
                    <p class="text-xs text-slate-500 mt-1"><strong>Description:</strong> ${subDesc}</p>
                    ${linkHtml}
                </div>

                ${notesHtml}

                <div class="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span class="text-xs font-bold text-slate-700">Awarded Score: <span class="text-jci-blue">${subScore} pts</span></span>

                    <div class="flex items-center gap-2">
                        <button onclick="deleteSubmission('${sub.id || stdId}')" class="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold rounded-xl text-xs transition cursor-pointer">
                            <i class="fa-solid fa-trash mr-1"></i> Delete
                        </button>
                        <button onclick="openAuditModal('${sub.id || stdId}')" class="px-3.5 py-1.5 bg-jci-blue hover:bg-jci-navy text-white font-bold rounded-xl text-xs transition cursor-pointer">
                            <i class="fa-solid fa-clipboard-check mr-1"></i> Audit Score & Notes
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

export async function deleteSubmission(submissionId) {
    if (!confirm("Apakah Anda yakin ingin menghapus submission ini? Action ini tidak bisa dibatalkan.")) return;

    const endpointsToTry = [
        { url: `/submissions/${encodeURIComponent(submissionId)}`, method: 'DELETE' },
        { url: `/submissions/${encodeURIComponent(submissionId)}/`, method: 'DELETE' },
        { url: `/admin/submissions/${encodeURIComponent(submissionId)}`, method: 'DELETE' }
    ];

    let success = false;
    let lastError = "Method Not Allowed";

    for (const ep of endpointsToTry) {
        try {
            const res = await fetchAPI(ep.url, { method: ep.method });
            if (res && res.ok) {
                alert("Submission berhasil dihapus!");
                if (window.loadData) await window.loadData();
                success = true;
                break;
            } else if (res && res.status !== 405 && res.status !== 404) {
                const err = await res.json().catch(() => ({}));
                lastError = err.detail || err.message || lastError;
                break;
            }
        } catch (err) {
            console.warn(`Delete attempt failed for ${ep.url}:`, err);
        }
    }

    if (!success) {
        alert(`Gagal menghapus: ${lastError}`);
    }
}

export function openAuditModal(subId, chapterSubmissions = {}) {
    if (typeof chapterSubmissions === 'object' && Object.keys(chapterSubmissions).length > 0) {
        adminStore.submissions = Array.isArray(chapterSubmissions) ? chapterSubmissions : Object.values(chapterSubmissions);
    }
    const sub = adminStore.submissions.find(s => String(s.id) === String(subId)) || (typeof subId === 'object' ? subId : null);
    if (!sub) return alert("Submission tidak ditemukan!");

    const std = adminStore.standards.find(s => String(s.id || s.standard_id || s.code) === String(sub.standard_id));
    const maxScore = std ? (std.max_score || std.weight || std.score || 10) : 100;

    if (document.getElementById('auditSubId')) document.getElementById('auditSubId').value = sub.id || subId;
    if (document.getElementById('auditModalTitle')) document.getElementById('auditModalTitle').textContent = `[${sub.standard_id}] ${sub.title || sub.submission_title || sub.standard_id}`;
    if (document.getElementById('auditModalDesc')) document.getElementById('auditModalDesc').textContent = sub.description || 'Tidak ada deskripsi.';

    const scoreInput = document.getElementById('auditScore');
    if (scoreInput) {
        scoreInput.value = sub.score_earned || sub.score || 0;
        scoreInput.setAttribute('max', maxScore);
        scoreInput.setAttribute('data-max', maxScore);
    }

    const maxBadge = document.getElementById('auditScoreMaxLabel');
    if (maxBadge) maxBadge.textContent = `(Max Allowed: ${maxScore} pts)`;

    const urlContainer = document.getElementById('auditModalUrlContainer');
    if (urlContainer) {
        let linksHtml = '';
        const rawUrl = sub.url || sub.evidence_url;
        
        if (rawUrl) {
            let urlList = [];
            if (rawUrl.startsWith('[')) {
                try { urlList = JSON.parse(rawUrl); } catch(e) { urlList = [rawUrl]; }
            } else if (rawUrl.includes(',')) {
                urlList = rawUrl.split(',').map(s => s.trim()).filter(Boolean);
            } else {
                urlList = [rawUrl];
            }
            urlList.forEach((u, uIdx) => {
                linksHtml += `<a href="${u}" target="_blank" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-jci-blue hover:bg-blue-100 rounded-xl font-bold text-xs hover:underline mr-2 mb-1.5"><i class="fa-solid fa-arrow-up-right-from-square"></i> Link Bukti ${uIdx + 1}</a>`;
            });
        }

        if (sub.file) {
            let filesArr = [];
            const rawFile = String(sub.file).trim();
            if (rawFile.startsWith('[')) {
                try { filesArr = JSON.parse(rawFile); } catch (e) { filesArr = [rawFile]; }
            } else {
                filesArr = [rawFile];
            }
            filesArr.forEach((fPath, fIdx) => {
                const cleanUrl = fPath.startsWith('/') ? fPath : `/${fPath}`;
                const fName = fPath.split('/').pop().replace(/^\d+_/, '');
                linksHtml += `<a href="${cleanUrl}" target="_blank" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-xl font-bold text-xs hover:underline mr-2 mb-1.5"><i class="fa-solid fa-file-arrow-down"></i> Berkas ${fIdx + 1}: ${fName}</a>`;
            });
        }

        urlContainer.innerHTML = linksHtml || `<span class="text-slate-400 italic text-xs">No URL or files provided</span>`;
    }

    if (document.getElementById('auditStatus')) document.getElementById('auditStatus').value = sub.status === 'Approved' ? 'Approved' : (sub.status || 'Revision Requested');
    if (document.getElementById('auditNotes')) document.getElementById('auditNotes').value = sub.evaluator_notes || '';
    handleAuditStatusChange(document.getElementById('auditStatus') ? document.getElementById('auditStatus').value : 'Approved');

    safeOpenModal('auditModal');
}

export function closeAuditModal() {
    safeCloseModal('auditModal');
}

export function handleAuditStatusChange(status) {
    const scoreGroup = document.getElementById('auditScoreGroup');
    if (scoreGroup) {
        if (status === 'Approved') scoreGroup.classList.remove('hidden');
        else scoreGroup.classList.add('hidden');
    }
}

export async function handleAuditFormSubmit(e) {
    if (e) e.preventDefault();
    const subId = document.getElementById('auditSubId').value;
    const status = document.getElementById('auditStatus').value;
    const scoreInput = document.getElementById('auditScore');
    const score = status === 'Approved' ? parseInt(scoreInput.value || 0) : 0;
    const maxScoreAllowed = parseInt(scoreInput ? (scoreInput.getAttribute('data-max') || scoreInput.getAttribute('max') || 100) : 100);
    const notes = document.getElementById('auditNotes') ? document.getElementById('auditNotes').value.trim() : '';

    if (status === 'Approved' && score > maxScoreAllowed) {
        return alert(`Skor melebihi batas maksimal! Nilai maksimal standar ini adalah ${maxScoreAllowed} pts.`);
    }

    const endpointsToTry = [
        { url: `/submissions/audit/${subId}`, method: 'PUT' },
        { url: `/admin/verify/${subId}`, method: 'PUT' }
    ];

    let success = false;
    let lastError = "Gagal mengaudit submission";

    for (const ep of endpointsToTry) {
        try {
            const res = await fetchAPI(ep.url, {
                method: ep.method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: status, score: score, score_earned: score, evaluator_notes: notes })
            });
            if (res && res.ok) {
                const result = await res.json();
                alert(result.message || "Audit berhasil disimpan!");
                closeAuditModal();
                if (typeof window.loadData === 'function') window.loadData();
                success = true;
                break;
            }
        } catch (err) {
            console.warn(`Audit attempt failed for ${ep.url}:`, err);
        }
    }

    if (!success) {
        alert("Error: " + lastError);
    }
}