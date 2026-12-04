import { fetchAPI } from './api.js';

let activeKpiTemplateSchema = [];
let kpiEvidenceFilesMap = {}; // Menyimpan array URL file yang diupload per fieldKey
let subInputOptionsRegistry = {}; // Menyimpan daftar opsi untuk paired_list

const KPI_ASPECT_FAQ_GUIDES = [
    {
        match: ['member', 'keanggotaan', 'lbod'],
        tips: 'Pastikan daftar anggota aktif, bukti pelunasan dues nasional/internasional, dan tautan database anggota dapat diakses (Anyone with the link can view).',
        faq: 'Jika masih ada anggota baru dalam proses deklarasi JCI.cc, lampirkan bukti pembayaran/invoice resmi dari JCI Indonesia.'
    },
    {
        match: ['legal', 'legalitas', 'ad/art', 'npwp'],
        tips: 'Kumpulkan seluruh dokumen legalitas chapter (AD/ART, Akta, SK Kemenkumham, NPWP, Rekening Bank, Laporan Keuangan) dalam 1 folder Google Drive terstruktur.',
        faq: 'Dokumen yang sedang dalam proses perpanjangan tetap dapat dilampirkan tanda terima pengurusan resminya.'
    },
    {
        match: ['poa', 'plan of action', 'strategic'],
        tips: 'Lampirkan dokumen POA tahun berjalan yang sudah disahkan serta ringkasan realisasi program terhadap target awal tahun.',
        faq: 'Persentase ketercapaian POA dihitung berdasarkan program terlaksana dibagi total rencana program yang disetujui.'
    },
    {
        match: ['impact', 'community', 'project'],
        tips: 'Sertakan dokumentasi foto kegiatan, laporan dampak terukur (jumlah penerima manfaat/mitra), dan tautan Project Report bila ada.',
        faq: 'Program kolaborasi lintas chapter tetap dapat diklaim selama mencantumkan peran dan kontribusi chapter secara jelas.'
    },
    {
        match: ['skill', 'training', 'trainer'],
        tips: 'Cantumkan daftar pelatihan resmi JCI (JCI Impact, JCI Achieve, dll.), tanggal pelaksanaan, daftar hadir peserta, dan nama Certified Trainer.',
        faq: 'Sertifikat atau daftar hadir digital dari panitia penyelenggara wajib dilampirkan sebagai bukti.'
    },
    {
        match: ['national', 'natcon', 'apdc', 'event'],
        tips: 'Lampirkan bukti registrasi delegasi resmi atau SK/laporan kepanitiaan apabila chapter menjadi tuan rumah event nasional.',
        faq: 'Nama delegasi yang diklaim harus terdaftar sebagai anggota resmi chapter pada periode berjalan.'
    },
    {
        match: ['international', 'aspac', 'world congress'],
        tips: 'Gunakan bukti konfirmasi registrasi resmi JCI.cc atau sertifikat kehadiran event internasional dalam 1 file PDF / folder Drive.',
        faq: 'Delegasi yang hadir secara penuh sesuai daftar registrasi resmi JCI.cc berhak mendapatkan poin penuh.'
    },
    {
        match: ['brand', 'pr', 'media', 'website', 'socmed'],
        tips: 'Pastikan tautan website aktif, akun media sosial resmi chapter, dan kliping liputan media/press release dapat dibuka tanpa login khusus.',
        faq: 'Gunakan logo resmi JCI Indonesia & JCI sesuai panduan identitas merek (Brand Guidelines).'
    },
    {
        match: ['award', 'awarding'],
        tips: 'Cantumkan daftar penghargaan lokal maupun pengajuan nominasi JCI Indonesia Awards / ASPAC Awards beserta bukti submit.',
        faq: 'Project Report yang sudah disubmit di menu Project Reports & Awards dapat ditautkan kembali di aspek ini.'
    }
];

function getAspectFaqHelper(tabTitle = '', tabIdx = 0) {
    const low = String(tabTitle || '').toLowerCase();
    const matched = KPI_ASPECT_FAQ_GUIDES.find(g => g.match.some(k => low.includes(k)));
    if (matched) return matched;
    return {
        tips: `Lengkapi seluruh kriteria pada Aspek #${tabIdx + 1} (${tabTitle}) dan pastikan tautan bukti Google Drive terbuka untuk Evaluator.`,
        faq: 'Gunakan tombol "Simpan Draft" kapan saja untuk menyimpan progres sementara sebelum menekan "Submit Final".'
    };
}

export async function renderDynamicKpiForm() {
    const navContainer = document.getElementById('dynamicKpiTabNav');
    const formContainer = document.getElementById('dynamicKpiTabContainer');

    if (!navContainer || !formContainer) return;

    try {
        let res = await fetchAPI('/kpi/schema');
        if (!res || !res.ok) res = await fetchAPI('/kpi/template');

        if (!res || !res.ok) {
            formContainer.innerHTML = `<div class="p-6 text-center text-xs text-rose-500 bg-rose-50 rounded-xl border border-rose-200">Gagal memuat template KPI.</div>`;
            return;
        }

        activeKpiTemplateSchema = await res.json();
        kpiEvidenceFilesMap = {};
        subInputOptionsRegistry = {};

        if (!Array.isArray(activeKpiTemplateSchema) || activeKpiTemplateSchema.length === 0) {
            navContainer.innerHTML = '';
            formContainer.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">Belum ada struktur form KPI template.</div>`;
            return;
        }

        const tabs = activeKpiTemplateSchema;

        const optionsHtml = tabs.map((tab, idx) =>
            `<option value="${idx}" class="text-slate-900 bg-white font-bold">Aspek #${idx + 1}: ${tab.title || tab.id}</option>`
        ).join('');

        const buttonsHtml = tabs.map((tab, idx) => {
            return `
                <button type="button" 
                        onclick="switchDynamicKpiTab(${idx})" 
                        id="kpi-dyn-btn-${idx}" 
                        class="dynamic-kpi-tab-btn px-3.5 py-2 font-bold text-xs rounded-xl transition whitespace-nowrap cursor-pointer ${
                            idx === 0 
                                ? 'bg-emerald-600 text-white shadow-xs' 
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }">
                    ${tab.title || tab.id}
                </button>
            `;
        }).join('');

        navContainer.innerHTML = `
            <div class="block xl:hidden w-full mb-4">
                <div class="bg-gradient-to-r from-slate-900 to-emerald-900 p-3.5 rounded-2xl shadow-md border border-white/10 space-y-1.5">
                    <label class="block font-extrabold text-emerald-400 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                        <i class="fa-solid fa-list-check"></i> Pilih Aspek Penilaian KPI
                    </label>
                    <div class="relative">
                        <select id="mobileKpiTabSelect" onchange="switchDynamicKpiTab(this.value)" class="w-full p-3 bg-white text-slate-900 border-2 border-emerald-500 rounded-xl font-extrabold text-xs focus:ring-4 focus:ring-emerald-500/30 focus:outline-none appearance-none cursor-pointer shadow-inner">
                            ${optionsHtml}
                        </select>
                        <div class="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-emerald-700">
                            <i class="fa-solid fa-chevron-down text-xs font-black"></i>
                        </div>
                    </div>
                </div>
            </div>

            <div class="hidden xl:flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 w-full">
                ${buttonsHtml}
            </div>
        `;

        formContainer.innerHTML = tabs.map((tab, idx) => {
            const fieldsHtml = (tab.fields || []).map(field => renderSingleKpiField(field)).join('');
            const guide = getAspectFaqHelper(tab.title || tab.id, idx);
            const aspectMaxPts = (tab.fields || []).reduce((acc, f) => acc + Number(f.max_score || f.max_points || f.weight || 0), 0);

            return `
                <div id="kpi-dyn-content-${idx}" class="dynamic-kpi-tab-content space-y-4 ${idx === 0 ? '' : 'hidden'}">
                    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                        <div>
                            <h3 class="font-extrabold text-sm text-slate-800">${tab.title || tab.id}</h3>
                            <span class="text-[10px] font-bold text-slate-400 uppercase">Aspect #${idx + 1} of ${tabs.length}${aspectMaxPts > 0 ? ` • Max ${aspectMaxPts} pts` : ''}</span>
                        </div>
                        <button type="button" onclick="toggleKpiAspectFaq(${idx})"
                            class="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1.5">
                            <i class="fa-solid fa-circle-question text-sky-600"></i> Panduan & FAQ Aspek
                        </button>
                    </div>

                    <div id="kpi-aspect-faq-${idx}" class="hidden p-3.5 rounded-2xl bg-sky-50/80 border border-sky-200 text-xs space-y-1.5">
                        <div class="font-extrabold text-sky-950 flex items-center gap-1.5">
                            <i class="fa-solid fa-lightbulb text-amber-500"></i> Panduan Pengisian & Bukti:
                        </div>
                        <p class="text-slate-700 leading-relaxed">${guide.tips}</p>
                        <div class="pt-1 text-[11px] text-sky-900">
                            <strong>FAQ Evaluator:</strong> ${guide.faq}
                        </div>
                    </div>

                    <div class="grid grid-cols-1 gap-4">
                        ${fieldsHtml || '<p class="text-xs text-slate-400 italic">Belum ada field kriteria pada tab ini.</p>'}
                    </div>
                </div>
            `;
        }).join('');

        attachDynamicKpiCalculations();
        await loadExistingKpiSubmission();

    } catch (err) {
        console.error("Gagal memuat dynamic KPI form:", err);
    }
}

export function toggleKpiAspectFaq(idx) {
    const el = document.getElementById(`kpi-aspect-faq-${idx}`);
    if (el) el.classList.toggle('hidden');
}
window.toggleKpiAspectFaq = toggleKpiAspectFaq;

function buildOptionsHtml(options = [], selectedVal = '') {
    return `<option value="">-- Pilih Opsi --</option>` + (options || []).map(opt => {
        const optVal = opt.label || opt.value || opt;
        const optScore = opt.score ?? opt.points ?? 0;
        const isSel = String(optVal) === String(selectedVal) ? 'selected' : '';
        return `<option value="${optVal}" ${isSel}>${optVal} (${optScore >= 0 ? '+' + optScore : optScore} pts)</option>`;
    }).join('');
}

function renderSubInputElement(fieldKey, subInput, index, totalSubInputs) {
    const subId = subInput.id || `part_${index + 1}`;
    const subKey = totalSubInputs === 1 ? fieldKey : `${fieldKey}__${subId}`;
    const type = subInput.type || 'text';
    const placeholderText = subInput.label || 'Masukkan isian...';
    const subLabelHtml = subInput.label
        ? `<label class="block font-bold text-[11px] text-slate-600 mb-1">${subInput.label}</label>`
        : '';

    subInputOptionsRegistry[subKey] = subInput.options || [];

    let controlHtml = '';

    if (type === 'select' && Array.isArray(subInput.options)) {
        controlHtml = `
            <select id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" class="kpi-dynamic-input w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                ${buildOptionsHtml(subInput.options)}
            </select>
        `;
    } else if (type === 'paired_list') {
        controlHtml = `
            <div class="space-y-2" id="paired_list_container_${subKey}" data-paired-key="${subKey}">
                <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 paired-list-row">
                    <input type="text" placeholder="${placeholderText} 1..." oninput="calculateEstimatedKpiScore()" class="paired-row-text sm:w-3/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                    <select onchange="calculateEstimatedKpiScore()" class="paired-row-select sm:w-2/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                        ${buildOptionsHtml(subInput.options)}
                    </select>
                    <button type="button" onclick="addKpiPairedRow('${subKey}')" class="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer">
                        <i class="fa-solid fa-plus"></i> Tambah Baris
                    </button>
                </div>
            </div>
        `;
    } else if (type === 'paired_text_select') {
        controlHtml = `
            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2" id="paired_single_${subKey}" data-paired-single-key="${subKey}">
                <input type="text" placeholder="${placeholderText}" oninput="calculateEstimatedKpiScore()" class="paired-single-text sm:w-3/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                <select onchange="calculateEstimatedKpiScore()" class="paired-single-select sm:w-2/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                    ${buildOptionsHtml(subInput.options)}
                </select>
            </div>
        `;
    } else if (type === 'checkbox') {
        const cbScore = subInput.checkbox_score ?? 0;
        controlHtml = `
            <label class="inline-flex items-center space-x-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-emerald-50/40 transition w-full">
                <input type="checkbox" id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" class="kpi-dynamic-checkbox w-4 h-4 text-emerald-600 rounded cursor-pointer" onchange="calculateEstimatedKpiScore()">
                <span class="text-xs font-bold text-slate-700">Ya / Sudah Dilaksanakan ${cbScore ? `<span class="text-emerald-600">(+${cbScore} pts)</span>` : ''}</span>
            </label>
        `;
    } else if (type === 'dynamic_list') {
        const ptsPerRow = subInput.score_per_item ?? 0;
        const ptsBadge = ptsPerRow > 0 ? `<span class="text-[10px] font-bold text-emerald-600 ml-1">(+${ptsPerRow} pts / baris terisi)</span>` : '';
        controlHtml = `
            <div class="space-y-2" id="dyn_list_container_${subKey}">
                <div class="flex items-center gap-2 dyn-list-row">
                    <input type="text" name="${subKey}[]" data-parent-key="${subKey}" oninput="calculateEstimatedKpiScore()" placeholder="Isian 1..." class="kpi-dynamic-list-item w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                    <button type="button" onclick="addKpiDynamicRow('${subKey}')" class="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer">
                        <i class="fa-solid fa-plus"></i> Tambah Baris
                    </button>
                </div>
            </div>
            ${ptsBadge}
        `;
    } else if (type === 'file') {
        const fScore = subInput.file_score ?? 0;
        controlHtml = `
            <div class="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-50 p-2.5 border border-slate-200 rounded-xl">
                <input type="file" accept="image/*,.pdf,.doc,.docx" onchange="handleKpiInlineFileUpload(this, '${subKey}')" class="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-jci-blue file:text-white hover:file:bg-jci-navy cursor-pointer">
                <input type="hidden" id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" class="kpi-dynamic-input">
                <div id="kpi_file_preview_${subKey}" class="text-[11px] text-slate-400 italic">Belum ada file (${fScore > 0 ? `+${fScore} pts` : 'Wajib Lampiran'})</div>
            </div>
        `;
    } else if (type === 'number') {
        controlHtml = `
            <input type="number" id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" placeholder="0" min="0" class="kpi-dynamic-input w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        `;
    } else if (type === 'textarea') {
        controlHtml = `
            <textarea id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" rows="3" placeholder="Jelaskan secara rinci..." class="kpi-dynamic-input w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"></textarea>
        `;
    } else {
        controlHtml = `
            <input type="text" id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" placeholder="Masukkan jawaban..." class="kpi-dynamic-input w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        `;
    }

    return `
        <div class="space-y-1">
            ${subLabelHtml}
            ${controlHtml}
        </div>
    `;
}

function renderSingleKpiField(field) {
    const key = field.key || field.id;
    const label = field.label || field.title || key;
    const maxPts = field.max_score || field.max_points || field.weight || 0;
    const desc = field.description ? `<p class="text-[11px] text-slate-500 mb-2">${field.description}</p>` : '';

    const subInputs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
        ? field.sub_inputs
        : [{
            id: 'part_1',
            type: field.type || (field.options && field.options.length > 0 ? 'select' : 'text'),
            label: '',
            options: field.options || [],
            score_per_item: field.score_per_item || 0,
            checkbox_score: field.max_score || 0
        }];

    const inputsGroupHtml = subInputs.map((si, idx) => renderSubInputElement(key, si, idx, subInputs.length)).join('');

    let evidenceInputHtml = '';
    if (field.require_evidence) {
        kpiEvidenceFilesMap[key] = [];
        evidenceInputHtml = `
            <div class="mt-3 pt-3 border-t border-slate-200/80 space-y-2.5 bg-slate-50/70 p-3 rounded-xl border">
                <div class="flex items-center justify-between">
                    <span class="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
                        <i class="fa-solid fa-paperclip text-jci-blue"></i> Lampiran Bukti Pendukung (Wajib Minimal 1 Link atau File)
                    </span>
                    <div class="flex items-center gap-1.5">
                        <button type="button" onclick="addKpiEvidenceLinkRow('${key}')" class="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-jci-blue rounded-lg font-bold text-[10px] transition cursor-pointer">
                            <i class="fa-solid fa-plus"></i> + Tambah Link URL
                        </button>
                        <button type="button" onclick="document.getElementById('kpi_ev_file_input_${key}').click()" class="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg font-bold text-[10px] transition cursor-pointer">
                            <i class="fa-solid fa-cloud-arrow-up"></i> + Upload Berkas/Foto
                        </button>
                        <input type="file" id="kpi_ev_file_input_${key}" multiple class="hidden" onchange="handleKpiMultiEvidenceUpload(this, '${key}')">
                    </div>
                </div>

                <div id="kpi_ev_links_container_${key}" class="space-y-1.5">
                    <div class="flex items-center gap-2 kpi-ev-link-row">
                        <input type="text" data-ev-link-key="${key}" placeholder="Tautan Google Drive / Dokumen (misal: drive.google.com/...)" class="kpi-ev-link-input w-full p-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-jci-blue">
                    </div>
                </div>

                <div id="kpi_ev_files_list_${key}" class="space-y-1"></div>
            </div>
        `;
    }

    return `
        <div class="space-y-2.5 bg-white p-4 border border-slate-200 rounded-2xl shadow-2xs">
            <div class="flex items-center justify-between">
                <label class="block font-extrabold text-xs text-slate-800">${label}</label>
                <div class="flex items-center gap-1.5">
                    <span id="kpi_item_earned_${key}" class="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">0 pts</span>
                    ${maxPts > 0 ? `<span class="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">/ Max: ${maxPts} pts</span>` : ''}
                </div>
            </div>
            ${desc}
            <div class="space-y-3">
                ${inputsGroupHtml}
            </div>
            ${evidenceInputHtml}
        </div>
    `;
}

export function addKpiEvidenceLinkRow(fieldKey, val = '') {
    const container = document.getElementById(`kpi_ev_links_container_${fieldKey}`);
    if (!container) return;

    const rowId = `evlink_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const div = document.createElement('div');
    div.className = 'flex items-center gap-2 kpi-ev-link-row';
    div.id = rowId;
    div.innerHTML = `
        <input type="text" data-ev-link-key="${fieldKey}" value="${val}" placeholder="Tautan bukti tambahan..." class="kpi-ev-link-input w-full p-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-jci-blue">
        <button type="button" onclick="document.getElementById('${rowId}').remove()" class="p-2 text-rose-500 hover:bg-rose-50 rounded-lg text-xs cursor-pointer"><i class="fa-solid fa-trash-can"></i></button>
    `;
    container.appendChild(div);
}
window.addKpiEvidenceLinkRow = addKpiEvidenceLinkRow;

export async function handleKpiMultiEvidenceUpload(inputEl, fieldKey) {
    if (!inputEl.files || inputEl.files.length === 0) return;

    const formData = new FormData();
    for (let i = 0; i < inputEl.files.length; i++) {
        formData.append('files', inputEl.files[i]);
    }

    const listEl = document.getElementById(`kpi_ev_files_list_${fieldKey}`);
    if (listEl) {
        listEl.insertAdjacentHTML('beforeend', `<div id="uploading_${fieldKey}" class="text-[11px] text-jci-blue font-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah ${inputEl.files.length} berkas...</div>`);
    }

    try {
        const res = await fetchAPI('/kpi/upload-evidence', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Gagal mengunggah berkas");

        if (!kpiEvidenceFilesMap[fieldKey]) kpiEvidenceFilesMap[fieldKey] = [];
        (data.urls || []).forEach(u => kpiEvidenceFilesMap[fieldKey].push(u));
        renderKpiEvidenceFilesList(fieldKey);
    } catch (err) {
        alert("Gagal upload file bukti: " + err.message);
    } finally {
        const loader = document.getElementById(`uploading_${fieldKey}`);
        if (loader) loader.remove();
        inputEl.value = '';
    }
}
window.handleKpiMultiEvidenceUpload = handleKpiMultiEvidenceUpload;

export function removeKpiEvidenceFile(fieldKey, idx) {
    if (Array.isArray(kpiEvidenceFilesMap[fieldKey])) {
        kpiEvidenceFilesMap[fieldKey].splice(idx, 1);
        renderKpiEvidenceFilesList(fieldKey);
    }
}
window.removeKpiEvidenceFile = removeKpiEvidenceFile;

function renderKpiEvidenceFilesList(fieldKey) {
    const listEl = document.getElementById(`kpi_ev_files_list_${fieldKey}`);
    if (!listEl) return;

    const files = kpiEvidenceFilesMap[fieldKey] || [];
    listEl.innerHTML = files.map((fUrl, idx) => {
        const fName = String(fUrl).split('/').pop().replace(/^\d+_/, '');
        return `
            <div class="flex items-center justify-between bg-emerald-50/80 border border-emerald-200 px-3 py-1.5 rounded-xl text-xs">
                <a href="${fUrl}" target="_blank" class="text-emerald-800 font-bold hover:underline truncate inline-flex items-center gap-1.5">
                    <i class="fa-solid fa-file-circle-check text-emerald-600"></i> ${idx + 1}. ${fName}
                </a>
                <button type="button" onclick="removeKpiEvidenceFile('${fieldKey}', ${idx})" class="text-rose-500 hover:text-rose-700 p-1 cursor-pointer" title="Hapus Berkas">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        `;
    }).join('');
}

export function addKpiPairedRow(subKey, textVal = '', selectedOpt = '') {
    const container = document.getElementById(`paired_list_container_${subKey}`);
    if (!container) return;

    const options = subInputOptionsRegistry[subKey] || [];
    const rowId = `prow_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const div = document.createElement('div');
    div.className = 'flex flex-col sm:flex-row items-stretch sm:items-center gap-2 paired-list-row mt-1.5';
    div.id = rowId;
    div.innerHTML = `
        <input type="text" value="${textVal}" placeholder="Isian tambahan..." oninput="calculateEstimatedKpiScore()" class="paired-row-text sm:w-3/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        <select onchange="calculateEstimatedKpiScore()" class="paired-row-select sm:w-2/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
            ${buildOptionsHtml(options, selectedOpt)}
        </select>
        <button type="button" onclick="removeKpiDynamicRow('${rowId}')" class="p-2.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl text-xs shrink-0 cursor-pointer" title="Hapus Baris">
            <i class="fa-solid fa-trash-can"></i>
        </button>
    `;
    container.appendChild(div);
    calculateEstimatedKpiScore();
}
window.addKpiPairedRow = addKpiPairedRow;

export function handleKpiInlineFileUpload(fileInput, subKey) {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('files', file);

    fetchAPI('/kpi/upload-evidence', { method: 'POST', body: formData })
        .then(r => r.json())
        .then(data => {
            const url = (data.urls && data.urls[0]) ? data.urls[0] : '';
            const hiddenInput = document.getElementById(`kpi_${subKey}`);
            const previewEl = document.getElementById(`kpi_file_preview_${subKey}`);
            if (hiddenInput) hiddenInput.value = url;
            if (previewEl && url) {
                previewEl.innerHTML = `<a href="${url}" target="_blank" class="text-emerald-700 font-bold hover:underline"><i class="fa-solid fa-circle-check"></i> ${file.name} terupload</a>`;
            }
            calculateEstimatedKpiScore();
        })
        .catch(err => alert("Gagal upload: " + err.message));
}
window.handleKpiInlineFileUpload = handleKpiInlineFileUpload;

export function addKpiDynamicRow(subKey, val = '') {
    const container = document.getElementById(`dyn_list_container_${subKey}`);
    if (!container) return;

    const rowId = `row_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const rowDiv = document.createElement('div');
    rowDiv.className = 'flex items-center gap-2 dyn-list-row mt-1.5';
    rowDiv.id = rowId;
    rowDiv.innerHTML = `
        <input type="text" name="${subKey}[]" data-parent-key="${subKey}" value="${val}" oninput="calculateEstimatedKpiScore()" placeholder="Isian tambahan..." class="kpi-dynamic-list-item w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        <button type="button" onclick="removeKpiDynamicRow('${rowId}')" class="p-2.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl text-xs shrink-0 cursor-pointer" title="Hapus Baris">
            <i class="fa-solid fa-trash-can"></i>
        </button>
    `;
    container.appendChild(rowDiv);
    calculateEstimatedKpiScore();
}

export function removeKpiDynamicRow(rowId) {
    const el = document.getElementById(rowId);
    if (el) el.remove();
    calculateEstimatedKpiScore();
}

window.addKpiDynamicRow = addKpiDynamicRow;
window.removeKpiDynamicRow = removeKpiDynamicRow;

export function switchDynamicKpiTab(targetIdx) {
    const idx = parseInt(targetIdx, 10);
    document.querySelectorAll('.dynamic-kpi-tab-content').forEach(el => el.classList.add('hidden'));

    document.querySelectorAll('.dynamic-kpi-tab-btn').forEach((btn, bIdx) => {
        if (bIdx === idx) {
            btn.className = "dynamic-kpi-tab-btn px-3.5 py-2 font-bold text-xs rounded-xl transition whitespace-nowrap cursor-pointer bg-emerald-600 text-white shadow-xs";
        } else {
            btn.className = "dynamic-kpi-tab-btn px-3.5 py-2 font-bold text-xs rounded-xl transition whitespace-nowrap cursor-pointer bg-slate-100 text-slate-600 hover:bg-slate-200";
        }
    });

    const targetContent = document.getElementById(`kpi-dyn-content-${idx}`);
    const mobileSelect = document.getElementById('mobileKpiTabSelect');

    if (targetContent) targetContent.classList.remove('hidden');
    if (mobileSelect) mobileSelect.value = idx;
}
window.switchDynamicKpiTab = switchDynamicKpiTab;

function attachDynamicKpiCalculations() {
    document.querySelectorAll('.kpi-dynamic-input').forEach(input => {
        input.addEventListener('change', calculateEstimatedKpiScore);
        input.addEventListener('keyup', calculateEstimatedKpiScore);
    });
}

export function collectKpiFormData() {
    const formData = {};

    document.querySelectorAll('.kpi-dynamic-input').forEach(input => {
        const key = input.getAttribute('data-key') || input.name || input.id.replace('kpi_', '');
        if (key) formData[key] = input.value || '';
    });

    document.querySelectorAll('.kpi-dynamic-checkbox').forEach(cb => {
        const key = cb.getAttribute('data-key') || cb.name;
        if (key) formData[key] = cb.checked ? 'Sudah / Ya' : '';
    });

    const dynamicLists = {};
    document.querySelectorAll('.kpi-dynamic-list-item').forEach(input => {
        const parentKey = input.getAttribute('data-parent-key');
        if (parentKey) {
            if (!dynamicLists[parentKey]) dynamicLists[parentKey] = [];
            if (input.value.trim()) {
                dynamicLists[parentKey].push(input.value.trim());
            }
        }
    });
    Object.keys(dynamicLists).forEach(pk => { formData[pk] = dynamicLists[pk]; });

    document.querySelectorAll('[data-paired-key]').forEach(container => {
        const subKey = container.getAttribute('data-paired-key');
        const rows = [];
        container.querySelectorAll('.paired-list-row').forEach(r => {
            const t = r.querySelector('.paired-row-text')?.value.trim() || '';
            const o = r.querySelector('.paired-row-select')?.value || '';
            if (t || o) rows.push({ text: t, option: o });
        });
        formData[subKey] = rows;
    });

    document.querySelectorAll('[data-paired-single-key]').forEach(container => {
        const subKey = container.getAttribute('data-paired-single-key');
        const t = container.querySelector('.paired-single-text')?.value.trim() || '';
        const o = container.querySelector('.paired-single-select')?.value || '';
        formData[subKey] = { text: t, option: o };
    });

    const evLinksMap = {};
    document.querySelectorAll('.kpi-ev-link-input').forEach(input => {
        const fKey = input.getAttribute('data-ev-link-key');
        if (fKey) {
            if (!evLinksMap[fKey]) evLinksMap[fKey] = [];
            if (input.value.trim()) evLinksMap[fKey].push(input.value.trim());
        }
    });
    Object.keys(evLinksMap).forEach(fKey => {
        formData[`${fKey}_evidence`] = evLinksMap[fKey];
    });
    Object.keys(kpiEvidenceFilesMap).forEach(fKey => {
        formData[`${fKey}_evidence_files`] = kpiEvidenceFilesMap[fKey] || [];
    });

    return formData;
}

export function validateKpiCompleteness() {
    const formData = collectKpiFormData();
    const missingItems = [];
    const missingEvidenceItems = [];
    let totalFields = 0;
    let filledFields = 0;

    (activeKpiTemplateSchema || []).forEach((tab, tabIdx) => {
        const tabTitle = tab.title || tab.id || `Aspek #${tabIdx + 1}`;
        (tab.fields || []).forEach(field => {
            totalFields += 1;
            const key = field.key || field.id;
            const label = field.label || field.title || key;
            const subInputs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
                ? field.sub_inputs
                : [{ id: 'part_1', type: field.type || 'text' }];

            let hasAnyAnswer = false;
            subInputs.forEach((si, sIdx) => {
                const subKey = subInputs.length === 1 ? key : `${key}__${si.id || `part_${sIdx + 1}`}`;
                const val = formData[subKey];
                if (Array.isArray(val) && val.length > 0) hasAnyAnswer = true;
                else if (val && typeof val === 'object' && (val.text || val.option)) hasAnyAnswer = true;
                else if (typeof val === 'string' && val.trim() !== '') hasAnyAnswer = true;
                else if (typeof val === 'number' && !isNaN(val)) hasAnyAnswer = true;
            });

            if (hasAnyAnswer) {
                filledFields += 1;
            } else {
                missingItems.push({ tabIdx, tabTitle, label });
            }

            if (field.require_evidence && hasAnyAnswer) {
                const links = Array.isArray(formData[`${key}_evidence`]) ? formData[`${key}_evidence`] : [];
                const files = Array.isArray(formData[`${key}_evidence_files`]) ? formData[`${key}_evidence_files`] : [];
                if (links.length === 0 && files.length === 0) {
                    missingEvidenceItems.push({ tabIdx, tabTitle, label });
                }
            }
        });
    });

    return { totalFields, filledFields, missingItems, missingEvidenceItems };
}

function openKpiValidationSummaryModal(report, onProceedSubmit) {
    document.getElementById('kpiCompletenessModal')?.remove();

    const pct = report.totalFields > 0 ? Math.round((report.filledFields / report.totalFields) * 100) : 100;
    const hasMissingEv = report.missingEvidenceItems.length > 0;
    const hasMissingFields = report.missingItems.length > 0;

    const evListHtml = hasMissingEv ? `
        <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5">
            <div class="font-extrabold text-rose-800 flex items-center gap-1.5">
                <i class="fa-solid fa-paperclip"></i> Bukti Wajib Belum Dilampirkan (${report.missingEvidenceItems.length}):
            </div>
            <ul class="space-y-1 max-h-28 overflow-y-auto text-[11px] text-rose-700">
                ${report.missingEvidenceItems.map(item => `
                    <li class="flex items-center justify-between gap-2">
                        <span class="truncate">• <strong>[${item.tabTitle}]</strong> ${item.label}</span>
                        <button type="button" onclick="document.getElementById('kpiCompletenessModal')?.remove(); switchDynamicKpiTab(${item.tabIdx});"
                            class="px-2 py-0.5 rounded bg-rose-200/80 hover:bg-rose-300 text-rose-900 font-bold shrink-0 cursor-pointer">
                            Lengkapi
                        </button>
                    </li>
                `).join('')}
            </ul>
        </div>
    ` : '';

    const missingListHtml = hasMissingFields ? `
        <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
            <div class="font-extrabold text-amber-900 flex items-center gap-1.5">
                <i class="fa-solid fa-triangle-exclamation"></i> Kriteria Masih Kosong (${report.missingItems.length}):
            </div>
            <ul class="space-y-1 max-h-32 overflow-y-auto text-[11px] text-amber-800">
                ${report.missingItems.map(item => `
                    <li class="flex items-center justify-between gap-2">
                        <span class="truncate">• <strong>[${item.tabTitle}]</strong> ${item.label}</span>
                        <button type="button" onclick="document.getElementById('kpiCompletenessModal')?.remove(); switchDynamicKpiTab(${item.tabIdx});"
                            class="px-2 py-0.5 rounded bg-amber-200/80 hover:bg-amber-300 text-amber-950 font-bold shrink-0 cursor-pointer">
                            Isi
                        </button>
                    </li>
                `).join('')}
            </ul>
        </div>
    ` : '';

    const modal = document.createElement('div');
    modal.id = 'kpiCompletenessModal';
    modal.className = 'fixed inset-0 z-[9999] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4 text-xs">
            <div class="flex items-start justify-between gap-2">
                <div>
                    <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold uppercase">
                        Checklist Kelengkapan KPI
                    </span>
                    <h4 class="text-sm font-extrabold text-slate-900 mt-1">
                        Keterisian Borang: ${report.filledFields} / ${report.totalFields} Kriteria (${pct}%)
                    </h4>
                </div>
                <button type="button" onclick="document.getElementById('kpiCompletenessModal')?.remove()"
                    class="text-slate-400 hover:text-slate-700 p-1 cursor-pointer">
                    <i class="fa-solid fa-xmark text-sm"></i>
                </button>
            </div>

            ${evListHtml}
            ${missingListHtml}

            <p class="text-slate-600 leading-relaxed">
                ${hasMissingEv
                    ? 'Terdapat kriteria terisi yang mewajibkan lampiran bukti. Disarankan melengkapi bukti terlebih dahulu agar tidak diminta revisi oleh Evaluator.'
                    : 'Anda tetap dapat mengirim pengajuan sekarang atau melengkapi kriteria yang masih kosong.'}
            </p>

            <div class="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" id="btnCancelKpiSubmitCheck"
                    class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer">
                    Kembali & Lengkapi
                </button>
                <button type="button" id="btnProceedKpiSubmitCheck"
                    class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer">
                    Tetap Submit Sekarang
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('btnCancelKpiSubmitCheck')?.addEventListener('click', () => modal.remove());
    document.getElementById('btnProceedKpiSubmitCheck')?.addEventListener('click', async () => {
        modal.remove();
        await onProceedSubmit?.();
    });
}

export function calculateKpiScoresBreakdown() {
    let totalScore = 0;
    const sectionScores = {};
    const schemaToUse = activeKpiTemplateSchema || [];
    const currentData = collectKpiFormData();

    schemaToUse.forEach((tab, idx) => {
        let tabScore = 0;
        const secKey = `s${idx + 1}`;
        const customId = tab.id || secKey;

        (tab.fields || []).forEach(field => {
            const key = field.key || field.id;
            const maxPts = field.max_score ?? 25;
            const scoringMode = field.scoring_mode || 'sum';
            const subInputs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
                ? field.sub_inputs
                : [{ id: 'part_1', type: field.type || 'text', options: field.options || [], score_per_item: field.score_per_item || 0, checkbox_score: maxPts }];

            let fieldEarned = 0;
            let selectMultiplierScore = null;
            let dynamicListCount = 0;

            subInputs.forEach((si, sIdx) => {
                const subKey = subInputs.length === 1 ? key : `${key}__${si.id || `part_${sIdx + 1}`}`;
                const val = currentData[subKey];

                if (si.type === 'select' && Array.isArray(si.options) && val) {
                    const opt = si.options.find(o => String(o.label || o.value || o) === String(val));
                    const s = opt ? parseInt(opt.score ?? 0, 10) : 0;
                    if (selectMultiplierScore === null) selectMultiplierScore = s;
                    fieldEarned += s;
                } else if (si.type === 'paired_list' && Array.isArray(val)) {
                    val.forEach(item => {
                        if (item && (item.text || item.option)) {
                            const opt = (si.options || []).find(o => String(o.label) === String(item.option));
                            if (opt) fieldEarned += parseInt(opt.score ?? 0, 10);
                        }
                    });
                } else if (si.type === 'paired_text_select' && val && typeof val === 'object') {
                    if (val.text || val.option) {
                        const opt = (si.options || []).find(o => String(o.label) === String(val.option));
                        if (opt) fieldEarned += parseInt(opt.score ?? 0, 10);
                    }
                } else if (si.type === 'dynamic_list') {
                    const arr = Array.isArray(val) ? val.filter(Boolean) : [];
                    dynamicListCount += arr.length;
                    const perRow = parseInt(si.score_per_item || 0, 10);
                    fieldEarned += (arr.length * perRow);
                } else if (si.type === 'checkbox') {
                    if (val === 'Sudah / Ya' || val === true) {
                        fieldEarned += parseInt(si.checkbox_score || 0, 10);
                    }
                } else if (si.type === 'file') {
                    if (val) fieldEarned += parseInt(si.file_score || 0, 10);
                } else if (si.type === 'number' && val) {
                    const num = parseInt(val || 0, 10);
                    if (!isNaN(num)) fieldEarned += num;
                }
            });

            if (scoringMode === 'multiply_select_list' && selectMultiplierScore !== null) {
                fieldEarned = selectMultiplierScore * dynamicListCount;
            }

            const finalFieldScore = Math.min(fieldEarned, maxPts);
            const badgeItemEl = document.getElementById(`kpi_item_earned_${key}`);
            if (badgeItemEl) badgeItemEl.textContent = `${finalFieldScore} pts`;

            tabScore += finalFieldScore;
        });

        sectionScores[secKey] = tabScore;
        sectionScores[customId] = tabScore;
        totalScore += tabScore;
    });

    return { totalScore, sectionScores };
}

export function calculateEstimatedKpiScore() {
    const { totalScore } = calculateKpiScoresBreakdown();
    const totalEl = document.getElementById('kpiScoreTotal');
    if (totalEl) totalEl.textContent = `${totalScore} pts`;
    return totalScore;
}
window.calculateEstimatedKpiScore = calculateEstimatedKpiScore;

async function submitKpiPayload(statusStr) {
    const chapterName = window.state?.currentChapter || localStorage.getItem('jci_chapter') || 'Jakarta';
    const formData = collectKpiFormData();
    const { totalScore, sectionScores } = calculateKpiScoresBreakdown();

    formData._section_scores = sectionScores;

    const payload = {
        chapter_name: chapterName,
        year: 2026,
        status: statusStr,
        self_score: totalScore,
        evaluator_score: totalScore,
        form_data: formData,
        membership_data: formData
    };

    try {
        const res = await fetchAPI('/kpi/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res && res.ok) {
            alert(statusStr === 'Draft' ? "Draft KPI berhasil disimpan!" : "Formulir KPI Self-Assessment berhasil dikirim!");
            await loadExistingKpiSubmission();
        } else {
            const err = await res.json();
            alert("Gagal menyimpan KPI: " + (err.detail || err.message || "Unknown error"));
        }
    } catch (err) {
        alert("Error menyimpan KPI: " + err.message);
    }
}

export async function handleSaveDraftKpi(e) {
    if (e) e.preventDefault();
    await submitKpiPayload('Draft');
}

export async function handleSubmitKpiForm(e) {
    if (e) e.preventDefault();
    const report = validateKpiCompleteness();
    if (report.missingEvidenceItems.length > 0 || report.missingItems.length > 0) {
        openKpiValidationSummaryModal(report, async () => {
            await submitKpiPayload('Submitted');
        });
        return;
    }
    await submitKpiPayload('Submitted');
}

export async function loadExistingKpiSubmission() {
    try {
        const chapterName = window.state?.currentChapter || localStorage.getItem('jci_chapter') || 'Jakarta';
        const res = await fetchAPI(`/kpi/my-submission?chapter_name=${encodeURIComponent(chapterName)}`);
        if (!res || !res.ok) return;

        const sub = await res.json();
        if (!sub) return;

        let formData = sub.form_data || sub.membership_data || {};
        if (typeof formData === 'string') {
            try { formData = JSON.parse(formData); } catch (e) { formData = {}; }
        }

        Object.keys(formData).forEach(key => {
            const val = formData[key];

            if (key.endsWith('_evidence_files') && Array.isArray(val)) {
                const baseKey = key.replace('_evidence_files', '');
                kpiEvidenceFilesMap[baseKey] = val;
                renderKpiEvidenceFilesList(baseKey);
                return;
            }

            if (key.endsWith('_evidence')) {
                const baseKey = key.replace('_evidence', '');
                const container = document.getElementById(`kpi_ev_links_container_${baseKey}`);
                if (container) {
                    const links = Array.isArray(val) ? val : (val ? [val] : []);
                    const firstInput = container.querySelector('.kpi-ev-link-input');
                    links.forEach((lVal, i) => {
                        if (i === 0 && firstInput) firstInput.value = lVal;
                        else if (i > 0) addKpiEvidenceLinkRow(baseKey, lVal);
                    });
                    return;
                }
            }

            const pairedContainer = document.getElementById(`paired_list_container_${key}`);
            if (pairedContainer && Array.isArray(val)) {
                const rows = pairedContainer.querySelectorAll('.paired-list-row');
                val.forEach((item, i) => {
                    if (rows[i]) {
                        const tEl = rows[i].querySelector('.paired-row-text');
                        const sEl = rows[i].querySelector('.paired-row-select');
                        if (tEl) tEl.value = item.text || '';
                        if (sEl) sEl.value = item.option || '';
                    } else {
                        addKpiPairedRow(key, item.text || '', item.option || '');
                    }
                });
                return;
            }

            const pairedSingle = document.getElementById(`paired_single_${key}`);
            if (pairedSingle && val && typeof val === 'object') {
                const tEl = pairedSingle.querySelector('.paired-single-text');
                const sEl = pairedSingle.querySelector('.paired-single-select');
                if (tEl) tEl.value = val.text || '';
                if (sEl) sEl.value = val.option || '';
                return;
            }

            if (Array.isArray(val)) {
                const container = document.getElementById(`dyn_list_container_${key}`);
                if (container && val.length > 0) {
                    const rows = container.querySelectorAll('.dyn-list-row');
                    val.forEach((itemVal, i) => {
                        if (rows[i]) {
                            const inputEl = rows[i].querySelector('input');
                            if (inputEl) inputEl.value = itemVal;
                        } else {
                            addKpiDynamicRow(key, itemVal);
                        }
                    });
                }
            } else {
                const input = document.getElementById(`kpi_${key}`) || document.querySelector(`[name="${key}"]`);
                if (input && val !== undefined && val !== null) {
                    if (input.type === 'checkbox') {
                        input.checked = (val === 'Sudah / Ya' || val === true || val === 'true');
                    } else {
                        input.value = val;
                        const previewEl = document.getElementById(`kpi_file_preview_${key}`);
                        if (previewEl && val) {
                            previewEl.innerHTML = `<a href="${val}" target="_blank" class="text-emerald-700 font-bold hover:underline"><i class="fa-solid fa-file-circle-check"></i> Lampiran Tersimpan</a>`;
                        }
                    }
                }
            }
        });

        const totalEl = document.getElementById('kpiScoreTotal');
        const badgeEl = document.getElementById('kpiStatusBadge');

        if (badgeEl) badgeEl.textContent = `Status: ${sub.status || 'Draft'}`;
        calculateEstimatedKpiScore();
        if (totalEl && sub.status === 'OK / Approved') {
            totalEl.textContent = `${sub.evaluator_score || 0} pts`;
        }

        const currentRole = window.state?.currentRole || localStorage.getItem('jci_role') || '';
        const isAdmin = currentRole === 'ADMIN' || currentRole === 'UserRole.ADMIN';
        if (sub.status === 'OK / Approved' && !isAdmin) {
            const formContainer = document.getElementById('dynamicKpiTabContainer');
            if (formContainer) {
                formContainer.querySelectorAll('input, select, textarea, button').forEach(el => {
                    el.disabled = true;
                    el.classList.add('opacity-70', 'cursor-not-allowed');
                });
            }
            if (badgeEl) {
                badgeEl.innerHTML = `<i class="fa-solid fa-lock mr-1"></i> Status: OK / Approved (Locked)`;
            }
        }
    } catch (err) {
        console.warn("Belum ada data submission tersimpan:", err);
    }
}

window.renderDynamicKpiForm = renderDynamicKpiForm;
window.handleSaveDraftKpi = handleSaveDraftKpi;
window.handleSubmitKpiForm = handleSubmitKpiForm;
window.validateKpiCompleteness = validateKpiCompleteness;