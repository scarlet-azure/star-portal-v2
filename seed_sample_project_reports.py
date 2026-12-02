import json
from datetime import datetime, timedelta
from sqlalchemy import text
from app.core.database import engine, Base
from app.models.models import ProjectReportSubmission

SAMPLE_SUBMISSIONS = [
    # 1. JCI Jakarta - Apply Award (Program 02: Entrepreneurship)
    {
        "chapter_name": "Jakarta",
        "project_title": "Jakarta Young Founders & SME Export Accelerator 2026",
        "apply_national_convention": True,
        "award_category": "Program 02. Best Local Entrepreneurship and Business Program",
        "award_pitch": "Menghubungkan 120 pendiri UMKM muda Jakarta dengan mentor ekspor dan angel investor, menghasilkan komitmen pendanaan Rp 4,2 Miliar.",
        "status": "Submitted",
        "evaluator_score": 0,
        "evaluator_notes": "",
        "answers_json": {
            "_selected_category": "Program 02. Best Local Entrepreneurship and Business Program",
            "local_organization": "JCI Jakarta",
            "nominator_email": "vp.business@jcijakarta.org",
            "purpose": "Membangun ekosistem akselerasi ekspor dan kesiapan pendanaan bagi wirausaha muda usia 18-40 tahun di wilayah DKI Jakarta.",
            "start_date": "2026-03-14",
            "end_date": "2026-08-22",
            "overview": "Program inkubasi 5 bulan meliputi business clinic, pitch battle, dan business matching bersama kamar dagang internasional.",
            "best_photos": [],
            "video_showcasing_url": "https://youtu.be/sample-jci-jakarta-accelerator",
            "ent_obj_1": "Membekali 120 wirausaha muda dengan keterampilan validasi pasar ekspor, tata kelola keuangan, dan pitching investor sesuai misi JCI.",
            "ent_obj_2": "Menggunakan metode bootcamp intensif 6 modul, pendampingan 1-on-1 oleh JCI Senators, serta Demo Day di hadapan 15 modal ventura.",
            "ent_obj_3": "Peserta dilatih membangun model bisnis berkelanjutan yang berorientasi solusi global dan kolaborasi lintas batas.",
            "ent_obj_4": "Selaras langsung dengan JCI Plan of Action pada pilar Enterprising Leadership dan pengembangan ekonomi kreatif.",
            "ent_fin_1": "Target transaksi B2B sebesar Rp 3 Miliar dan peningkatan omzet peserta rata-rata 35% dalam 6 bulan.",
            "ent_fin_2": "Diukur melalui survei pra- dan pasca-program, nilai MoU B2B yang ditandatangani, serta jumlah tenaga kerja baru yang terserap.",
            "ent_fin_3": "Program mencatatkan surplus bersih Rp 38.500.000 dari sponsor korporat dan biaya registrasi booth pameran.",
            "ent_fin_4": "100% surplus dialokasikan untuk dana bergulir pelatihan member baru dan subsidi delegasi JCI Jakarta ke ASPAC.",
            "ent_mem_1": "Menunjukkan nilai free enterprise dengan mendorong kemandirian ekonomi pemuda tanpa ketergantungan pada bantuan hibah konsumtif.",
            "ent_mem_2": "Membuka stan pameran gratis bagi 30 bisnis milik member JCI dan sesi business networking terstruktur.",
            "ent_brd_1": "Diliput oleh 8 media bisnis nasional dan menghasilkan lebih dari 180.000 impresi organik di Instagram dan LinkedIn.",
            "ent_brd_2": "Menjaring 42 calon anggota baru yang menghadiri sesi open house kewirausahaan sebelum bergabung.",
            "ent_brd_3": "Bekerja sama dengan Dinas PPKUKM DKI Jakarta dan 4 sponsor perbankan nasional.",
            "ent_brd_4": "Memposisikan JCI Jakarta sebagai inkubator pemimpin bisnis muda terdepan di ibu kota.",
            "ent_grw_1": "Bertambah 18 member baru resmi (+15% dari total keanggotaan awal tahun).",
            "ent_grw_2": "Meningkatkan kapasitas manajemen proyek panitia serta memperkuat relasi strategis dengan pemangku kepentingan kota.",
            "ent_sus_1": "Kampanye digital multi-kanal, kolaborasi micro-influencer bisnis, dan roadshow kampus.",
            "ent_sus_2": "Total 480 pendaftar dengan tingkat kehadiran Demo Day mencapai 92% (310 peserta).",
            "ent_sus_3": "Dinas PPKUKM DKI Jakarta, Bank Mandiri, dan Hipmi Jaya.",
            "ent_sus_4": "Sponsor menyediakan pendanaan penuh venue dan hadiah modal kerja, sementara mitra pemerintah membantu kurasi UMKM."
        }
    },
    # 2. JCI Jakarta - Regular Project Report (Belum Apply Award -> untuk uji tombol "Ajukan Award")
    {
        "chapter_name": "Jakarta",
        "project_title": "JCI Jakarta Green Supply Chain & Packaging Clinic",
        "apply_national_convention": False,
        "award_category": "Program 01. Best JCI RISE Project",
        "award_pitch": None,
        "status": "Submitted",
        "evaluator_score": 0,
        "evaluator_notes": "",
        "answers_json": {
            "_selected_category": "Program 01. Best JCI RISE Project",
            "local_organization": "JCI Jakarta",
            "nominator_email": "director.community@jcijakarta.org",
            "purpose": "Membantu produsen kemasan dan pelaku F&B lokal bertransisi ke rantai pasok ramah lingkungan dan efisien biaya.",
            "start_date": "2026-05-10",
            "end_date": "2026-09-15",
            "overview": "Workshop teknis dan audit efisiensi bahan baku kemasan bagi 65 pelaku industri F&B dan percetakan di Jabodetabek.",
            "best_photos": [],
            "video_showcasing_url": "https://drive.google.com/file/d/sample-green-packaging/view",
            "rise_obj_1": "Meningkatkan ketahanan operasional UMKM F&B melalui efisiensi biaya kemasan hingga 18% dan standar ekspor.",
            "rise_obj_2": "Mengintegrasikan pilar Sustain dan Evolve dari inisiatif JCI RISE ke dalam praktik manufaktur harian.",
            "rise_obj_3": "Fokus utama pada pilar Sustain (keberlanjutan usaha) dan Evolve (adaptasi teknologi ramah lingkungan).",
            "rise_obj_4": "Menciptakan tenaga kerja terampil yang memahami standar kemasan berkelanjutan untuk pasar regional.",
            "rise_obj_5": "Bukan proyek amal karena peserta membayar biaya komitmen dan memperoleh peningkatan margin usaha yang terukur.",
            "rise_fin_1": "Penghematan biaya produksi kolektif peserta mencapai Rp 620 juta per kuartal.",
            "rise_fin_2": "Sektor manufaktur kemasan ringan dan industri makanan-minuman.",
            "rise_fin_3": "Surplus Rp 14.200.000 digunakan untuk mendanai seri pelatihan lanjutan bagi anggota.",
            "rise_mem_1": "Mendorong inovasi swasta dalam memecahkan isu limbah industri secara menguntungkan.",
            "rise_mem_2": "Sesi business matching antara pemasok bahan baku daur ulang dengan pemilik merek lokal.",
            "rise_brd_1": "Menarik minat 25 profesional muda sektor manufaktur dan kreatif.",
            "rise_brd_2": "Dihadiri perwakilan asosiasi kemasan dan mitra korporat logistik.",
            "rise_brd_3": "Meningkatkan kredibilitas JCI Jakarta di sektor industri dan manufaktur.",
            "rise_brd_4": "Mendukung arah kepemimpinan wirausaha yang bertanggung jawab.",
            "rise_grw_1": "7 anggota baru bergabung setelah mengikuti rangkaian klinik bisnis (+5,8%).",
            "rise_grw_2": "Memperluas basis anggota dari latar belakang industri manufaktur dan rantai pasok.",
            "rise_grw_3": "Setiap peserta non-member didampingi satu buddy dari pengurus JCI Jakarta.",
            "rise_sus_1": "Promosi melalui asosiasi industri, LinkedIn, dan pameran kemasan nasional.",
            "rise_sus_2": "65 perusahaan berpartisipasi dengan skor kepuasan 4,8/5,0.",
            "rise_sus_3": "Asosiasi Industri Kemasan Indonesia dan 3 mitra percetakan lokal.",
            "rise_sus_4": "Mitra menyediakan studi kasus produksi nyata dan fasilitas kunjungan pabrik."
        }
    },
    # 3. JCI Jakarta - BoB Most Outstanding Local President
    {
        "chapter_name": "Jakarta",
        "project_title": "Transformasi Tata Kelola & Ekspansi Kolaborasi JCI Jakarta 2026",
        "apply_national_convention": True,
        "award_category": "BoB 07. Most Outstanding Local President",
        "award_pitch": "Memimpin pertumbuhan keanggotaan JCI Jakarta sebesar 24% dan mencatatkan rekor 14 proyek berdampak tinggi sepanjang tahun.",
        "status": "Shortlisted for Award",
        "evaluator_score": 88,
        "evaluator_notes": "Dokumentasi metrik pertumbuhan dan keuangan sangat kuat.",
        "answers_json": {
            "_selected_category": "BoB 07. Most Outstanding Local President",
            "local_organization": "JCI Jakarta",
            "nominator_email": "secretary@jcijakarta.org",
            "purpose": "Nominasi Local President JCI Jakarta 2026 atas kepemimpinan transformasional dan pencapaian 100% Efficiency.",
            "start_date": "2026-01-01",
            "end_date": "2026-10-31",
            "overview": "Kepemimpinan strategis yang memperkuat tata kelola digital, kemitraan korporat, dan kaderisasi pemimpin muda.",
            "best_photos": [],
            "video_showcasing_url": "https://youtu.be/sample-lp-jakarta",
            "president_nomination_reason": "Berhasil membawa JCI Jakarta meraih seluruh bintang 5-Star Program lebih awal serta meningkatkan retensi anggota hingga 91%.",
            "lp_ldr_1": "Mengamankan kemitraan sponsor tahunan senilai Rp 350 juta dan menambah 28 anggota baru.",
            "lp_ldr_2": "Meluncurkan sistem dashboard KPI internal chapter untuk memantau progres tiap komisi secara transparan.",
            "lp_ldr_3": "Mendampingi langsung proyek komisi yang sempat terkendala sponsor hingga sukses terlaksana.",
            "lp_org_1": "Menerapkan rapat evaluasi bulanan berbasis OKR dan mengambil peran aktif sebagai mentor proyek.",
            "lp_org_2": "Meningkatkan kecepatan eksekusi program dan kekompakan jajaran Board of Directors.",
            "lp_evt_1": "Memimpin langsung 4 flagship summit chapter dan menjadi pembicara utama di forum bisnis.",
            "lp_evt_2": "Hadir penuh pada National Convention, ASPAC, serta menjalin twinning dengan 3 chapter luar negeri.",
            "lp_val_1": "Menjunjung tinggi prinsip demokratis, transparansi anggaran, dan meritokrasi dalam penunjukan project director.",
            "lp_val_2": "Menginisiasi 3 program JCI RISE yang berfokus pada ketahanan UMKM dan literasi digital.",
            "lp_val_3": "Menjadi teladan pengusaha muda beretika yang aktif membina komunitas wirausaha.",
            "lp_inn_1": "Mengatasi tantangan rendahnya partisipasi rapat dengan format hybrid dan sesi business matching.",
            "lp_inn_2": "Memperkenalkan sistem membership onboarding terstruktur selama 60 hari pertama.",
            "lp_inn_3": "Menciptakan cadangan kas organisasi yang sehat untuk keberlanjutan kepengurusan berikutnya.",
            "lp_inn_4": "Memberikan penghargaan Member of the Month dan ruang eksperimen bagi project director baru."
        }
    },
    # 4. JCI Bandung - Apply Award (Program 07: Community Impact)
    {
        "chapter_name": "Bandung",
        "project_title": "Bandung Creative Tourism & Village Digitalization",
        "apply_national_convention": True,
        "award_category": "Program 07. Best Local Community Impact Program",
        "award_pitch": "Pemberdayaan 4 desa wisata di Bandung Raya dengan sistem pemesanan digital dan pelatihan hospitality.",
        "status": "Submitted",
        "evaluator_score": 0,
        "evaluator_notes": "",
        "answers_json": {
            "_selected_category": "Program 07. Best Local Community Impact Program",
            "local_organization": "JCI Bandung",
            "nominator_email": "pic@jcibandung.org",
            "purpose": "Meningkatkan pendapatan pengelola desa wisata lokal melalui digitalisasi paket wisata dan pelatihan pemandu.",
            "start_date": "2026-04-05",
            "end_date": "2026-09-20",
            "overview": "Pendampingan 6 bulan bagi pengelola desa wisata di Lembang dan Ciwidey untuk meningkatkan kunjungan wisatawan.",
            "best_photos": [],
            "video_showcasing_url": "https://youtu.be/sample-bandung-tourism",
            "com_obj_1": "Meningkatkan kapasitas manajerial dan pemasaran digital pengelola desa wisata lokal.",
            "com_obj_2": "Fokus pada pembangunan model bisnis wisata mandiri berbasis tiket dan paket pengalaman, bukan bantuan tunai.",
            "com_fin_1": "Anggaran disusun berbasis sponsorship industri pariwisata dan kemitraan platform perjalanan.",
            "com_fin_2": "Tantangan keterbatasan perangkat diatasi melalui hibah perangkat kasir digital dari mitra sponsor.",
            "com_fin_3": "Realisasi anggaran 96% sesuai rencana dengan surplus Rp 12 juta untuk kas chapter.",
            "com_mem_1": "32 member JCI Bandung terlibat aktif sebagai fasilitator pemasaran, keuangan, dan dokumentasi.",
            "com_mem_2": "Member mendapatkan pengalaman konsultasi bisnis lapangan dan jejaring dengan pemerintah daerah.",
            "com_brd_1": "Diliput media lokal Jawa Barat dan meningkatkan pengenalan JCI di komunitas kreatif Bandung.",
            "com_brd_2": "Menarik 19 kandidat baru yang tertarik pada proyek kewirausahaan sosial.",
            "com_brd_3": "Mendukung pengembangan pemimpin muda yang menciptakan perubahan positif berkelanjutan.",
            "com_grw_1": "11 anggota baru resmi dilantik dari kalangan pelaku industri kreatif dan pariwisata (+14%).",
            "com_grw_2": "Memperkuat hubungan kelembagaan dengan Dinas Pariwisata dan Kebudayaan.",
            "com_grw_3": "Mengadakan sesi open recruitment di akhir rangkaian festival desa wisata.",
            "com_sus_1": "Koperasi desa wisata telah mandiri mengelola kanal pemesanan digital dengan kenaikan omzet 42%.",
            "com_sus_2": "Pentingnya pendampingan pasca-pelatihan agar adaptasi teknologi berjalan konsisten.",
            "com_sus_3": "Menambahkan modul pelatihan bahasa asing dasar untuk pemandu lokal pada tahun berikutnya."
        }
    },
    # 5. JCI Surabaya - Apply Award (Program 05: International Cooperation)
    {
        "chapter_name": "Surabaya",
        "project_title": "East Java - Osaka Cross-Border Trade & Youth Forum 2026",
        "apply_national_convention": True,
        "award_category": "Program 05. Best International Cooperation Project",
        "award_pitch": "Kolaborasi twinning JCI Surabaya dan JCI Osaka yang menghasilkan 9 kesepakatan dagang bilateral.",
        "status": "Approved",
        "evaluator_score": 82,
        "evaluator_notes": "Kerja sama internasional terukur dengan output B2B yang jelas.",
        "answers_json": {
            "_selected_category": "Program 05. Best International Cooperation Project",
            "local_organization": "JCI Surabaya",
            "nominator_email": "intl@jcisurabaya.org",
            "purpose": "Membuka akses pasar Jepang bagi produk pangan olahan dan kerajinan Jawa Timur bersama JCI Osaka.",
            "start_date": "2026-02-18",
            "end_date": "2026-07-30",
            "overview": "Misi dagang dua arah dan forum bisnis daring-luring antara pengusaha muda Surabaya dan Osaka.",
            "best_photos": [],
            "video_showcasing_url": "https://youtu.be/sample-surabaya-osaka",
            "int_obj_1": "Mempererat hubungan twinning antara JCI Surabaya dan JCI Osaka melalui proyek perdagangan konkret.",
            "int_obj_2": "JCI Osaka berperan sebagai kurator buyer Jepang, sementara JCI Surabaya menyiapkan eksportir lokal.",
            "int_obj_3": "Memanfaatkan momentum jaringan JCI ASPAC untuk mempertemukan pelaku usaha tanpa perantara berlapis.",
            "int_fin_1": "Biaya misi dagang dibiayai melalui paket partisipasi delegasi dan sponsor perbankan.",
            "int_fin_2": "Pengelolaan anggaran transparan dengan laporan audit internal dalam 14 hari pasca-acara.",
            "int_fin_3": "Mencatatkan surplus Rp 25 juta yang disimpan sebagai dana cadangan delegasi internasional chapter.",
            "int_mem_1": "Mendorong prinsip perdagangan bebas yang adil dan saling menguntungkan antar pengusaha muda.",
            "int_mem_2": "Sesi kurasi produk standar ekspor Jepang dan simulasi negosiasi bisnis lintas budaya.",
            "int_brd_1": "Meningkatkan citra JCI Surabaya sebagai pintu gerbang jaringan bisnis internasional di Jawa Timur.",
            "int_brd_2": "Menarik 15 pengusaha muda berorientasi ekspor untuk bergabung sebagai anggota baru.",
            "int_brd_3": "Didukung penuh oleh Konsulat Jenderal dan Dinas Perindustrian & Perdagangan.",
            "int_brd_4": "Mewujudkan visi Global Networkers dalam rencana aksi JCI.",
            "int_grw_1": "9 member baru bergabung (+11%).",
            "int_grw_2": "Meningkatkan kompetensi komisi internasional chapter dalam mengelola delegasi asing.",
            "int_grw_3": "Menjadikan akses jaringan internasional sebagai proposisi nilai utama rekrutmen.",
            "int_sus_1": "Penandatanganan MoU tahunan dan jadwal kunjungan balasan ke Surabaya pada kuartal IV.",
            "int_sus_2": "Menyediakan penerjemah teknis lebih awal untuk mempercepat proses negosiasi kontrak."
        }
    }
]


def seed_sample_reports():
    Base.metadata.create_all(bind=engine, tables=[ProjectReportSubmission.__table__])

    now = datetime.utcnow()
    with engine.begin() as conn:
        for idx, item in enumerate(SAMPLE_SUBMISSIONS):
            # Hindari duplikasi jika script dijalankan lebih dari sekali
            exists = conn.execute(
                text("SELECT id FROM project_report_submissions WHERE chapter_name = :c AND project_title = :t"),
                {"c": item["chapter_name"], "t": item["project_title"]}
            ).first()
            if exists:
                continue

            ts = now - timedelta(days=(len(SAMPLE_SUBMISSIONS) - idx))
            conn.execute(
                text("""
                    INSERT INTO project_report_submissions
                    (chapter_name, project_title, answers_json, apply_national_convention,
                     award_category, award_pitch, status, evaluator_score, evaluator_notes,
                     submitted_at, updated_at)
                    VALUES
                    (:chapter_name, :project_title, :answers_json, :apply_national_convention,
                     :award_category, :award_pitch, :status, :evaluator_score, :evaluator_notes,
                     :submitted_at, :updated_at)
                """),
                {
                    "chapter_name": item["chapter_name"],
                    "project_title": item["project_title"],
                    "answers_json": json.dumps(item["answers_json"]),
                    "apply_national_convention": 1 if item["apply_national_convention"] else 0,
                    "award_category": item["award_category"],
                    "award_pitch": item["award_pitch"],
                    "status": item["status"],
                    "evaluator_score": item["evaluator_score"],
                    "evaluator_notes": item["evaluator_notes"],
                    "submitted_at": ts,
                    "updated_at": ts
                }
            )
    print("Berhasil menambahkan sample Project Reports (JCI Jakarta, Bandung, Surabaya)!")


if __name__ == "__main__":
    seed_sample_reports()
