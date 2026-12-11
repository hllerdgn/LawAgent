# ⚖️ LawAgent AI — Türk Hukuku RAG Sistemi

# ⚖️ LawAgent AI — Türk Hukuku Hibrit RAG & Hukuk Asistanı Sistemi

> Türk Borçlar Kanunu (TBK), Türk Ticaret Kanunu (TTK), Tüketicinin Korunması Hakkında Kanun (TKHK) ve Yargıtay emsal kararlarını kapsayan, yapay zeka destekli akıllı hukuk asistanı projesidir.

<div align="center">

[![Python](https://img.shields.io/badge/Python-3.10%20%7C%203.11-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.111+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6.4-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.1-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Qdrant](https://img.shields.io/badge/Qdrant-Vector_DB-DC2626?style=for-the-badge&logo=qdrant&logoColor=white)](https://qdrant.tech/)
[![Groq](https://img.shields.io/badge/Groq-LLaMA--3.3--70B-F05A28?style=for-the-badge&logo=fastapi&logoColor=white)](https://groq.com/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![License](https://img.shields.io/badge/Proje-Bitirme_Tezi-purple?style=for-the-badge)](assets/docs/)

<p align="center">
  <b>Türk Borçlar Kanunu (TBK), Türk Ticaret Kanunu (TTK), Tüketicinin Korunması Hakkında Kanun (TKHK) ve Yargıtay Emsal Kararları</b> üzerinde sıfır halüsinasyon, kaynak doğrulamalı ve deterministik yanıtlar üreten yeni nesil <b>Hibrit Retrieval-Augmented Generation (RAG)</b> sistemi.
</p>

[Özellikler](#-öne-çıkan-yetenekler) •
[Mimari](#-sistem-mimarisi) •
[Ekran Görüntüleri](#-arayüz-ve-görseller) •
[Hızlı Başlangıç](#-hızlı-başlangıç) •
[API ve Uç Noktalar](#-api-ve-uç-noktalar) •
[Proje Yapısı](#-proje-dizin-yapısı)

</div>

---

## 🏛️ Mimari ve Bileşenler

## 📌 Proje Özeti

Proje iki ana katmandan oluşmaktadır:
**LawAgent AI**, Türk hukuk literatüründeki karmaşık mevzuat maddeleri ve yüksek yargı içtihatları üzerinde yüksek doğrulukla sorgulama yapılabilmesi amacıyla geliştirilmiş uçtan uca bir yapay zeka platformudur.

1. **BACKEND (FastAPI & Hibrit RAG):**
   - **Retriever:** Mürşit-Base-TR-Retrieval (Dense Vektör) + BM25+ (Sparse Keyword) + Density-Aware Hybrid Fusion.
   - **Reranker:** Cross-Encoder (BAAI/bge-reranker-base) ile yüksek hassasiyetli yeniden sıralama.
   - **Generator:** Llama-3.3-70b (Groq API) ile deterministik [K1], [K2] atıflı hukuki yanıt üretimi.
   - **Legal Intent:** Sıfır gecikmeli hukuki niyet, sıfat ve kavram türü (Hak/Yükümlülük/Sorumluluk/Yetki) analiz motoru.
   - **Citation Engine:** Üretilen yanıtları kaynak maddelerle deterministik olarak doğrulayan ve filtreleyen atıf motoru.
     Geleneksel LLM'lerin karşılaştığı **hukuki halüsinasyon**, **kaynak uydurma** ve **güncel olmayan bilgi** problemlerini aşmak için geliştirilen mimari; çok aşamalı arama (_Dense + Sparse_), yoğunluk duyarlı hibrit füzyon (_Density-Aware Hybrid Fusion_), _Cross-Encoder Reranking_ ve _Deterministik Atıf Doğrulama Motoru_ içerir.

2. **FRONTEND (React 18 & Vite & Tailwind v4):**
   - Çoklu tema motoru (Hallmark Design System: Lumen, Cobalt, Carnival, Grid, Hum), interaktif sohbet arayüzü ve yönetici paneli.
     Bu çalışma, **Bilgisayar Mühendisliği Lisans Bitirme Tezi** kapsamında akademik metodoloji ve TÜBİTAK proje standartları gözetilerek hayata geçirilmiştir.

---

## 🌟 Öne Çıkan Yetenekler

### 🔍 1. Gelişmiş Hibrit Retrieval & Reranker

- **Dense Vector Search:** Türkçe hukuki metinler için optimize edilmiş `Mürşit-Base-TR-Retrieval` modeli ve `Qdrant` vektör veritabanı.
- **Sparse Lexical Search:** Türkçeye özgü morfolojik temizleme ve normalizasyon uygulayan
  optimize **BM25+** algoritması.
- **Density-Aware Fusion (Dinamik Alpha):** Sorgunun hukuki terim yoğunluğuna göre leksikal ve semantik arama ağırlıklarını gerçek zamanlı dengeler.
- **Cross-Encoder Reranker:** Geri getirilen aday chunk'ları `BAAI/bge-reranker-base` modeli ile yeniden sıralayarak en yüksek alaka düzeyini yakalar.

### 🛡️ 2. Hukuki Niyet ve Halüsinasyon Kontrolü

- **Zero-Latency Intent Engine (<1ms):** LLM gecikmesi olmadan sorgudan hukuki alan (_TBK, TTK, TKHK_), hukuki rol (_kiracı, alacaklı, tüketici, işçi vb._) ve kavram türünü (_hak, yükümlülük, yetki, sorumluluk_) analiz eder.
- **Kapsam Koruyucusu (Scope Checker):** Hukuk dışı veya kapsam dışı sorguları ön filtreleme ile tespit ederek kaynak tüketimini önler.
- **Deterministik Citation Engine:** LLM yanıtında geçen `[K1]`, `[K2]` atıflarını sadece fiilen alıntılanan mevzuat maddeleriyle doğrular; kaynağı olmayan atıfları yanıttan ayıklar.

### ⚡ 3. Çoklu Çalışma Modu ve Streaming (SSE)

- **FastAPI REST API & SSE:** `POST /ask/stream` uç noktası üzerinden Server-Sent Events ile token-by-token akıcı yanıt ve tamamlandığında JSON meta veri aktarımı.
- **Interaktif CLI Modu:** Terminal üzerinden doğrudan arama ve test imkanı sağlayan bağımsız CLI arayüzü (`python main.py --interactive`).

### 🎨 4. Kurumsal Web Arayüzü & Yönetim Portalı

- **Hallmark Design System:** 5 farklı tasarım teması (_Lumen, Cobalt, Carnival, Grid, Hum_) arasında tek tıkla geçiş imkanı sağlayan `ThemeProvider`.
- **Yönetici Paneli (Admin Portal):**
  - Web scraping ve veri kazıma işleri yönetimi (`ScrapeDashboard`).
  - Sanallaştırılmış mevzuat chunk inceleme ve `DiffPreview` karşılaştırma motoru (`react-window`).
  - Dinamik RAG hiperparametre yapılandırma paneli (k, alpha, sıcaklık, reranker eşiği).
  - Blog, Hizmet Alanları ve İletişim Mesajları içerik yönetim sistemi (CMS).

---

## 🏛️ Sistem Mimarisi

Aşağıdaki görsel ve akış şeması, kullanıcı sorgusunun arayüzden çıkıp çok aşamalı RAG hattından geçerek doğrulanmış yanıt ve token metrikleri olarak dönmesine kadar olan mimariyi özetlemektedir:

![LawAgent AI Sistem Mimarisi](assets/images/lawagent_architecture.svg)

```mermaid
flowchart TD
    User([👤 Kullanıcı / İstemci]) -->|Soru Girişi / Web UI & CLI| Scope{Kapsam ve Niyet Analizi\nLegal Intent Engine}

    subgraph PRE_PROCESSING ["Ön İşleme & Güvenlik"]
        Scope -->|Kapsam Dışı| Reject[Nazik Reddetme Yanıtı]
        Scope -->|Kapsam İçi| Intent[Alan, Rol ve Kavram Analizi\nTBK/TTK/TKHK]
    end

    subgraph RETRIEVAL ["Hibrit Arama & Yeniden Sıralama"]
        Intent --> Dense[Mürşit Dense Retriever\nQdrant Vector DB]
        Intent --> Sparse[Türkçe BM25+ Sparse\nLexical Search]
        Dense & Sparse --> Fusion[Density-Aware Hybrid Fusion\nDinamik Alpha Ağırlıklandırma]
        Fusion --> Rerank[Cross-Encoder Reranker\nBAAI/bge-reranker-base]
    end

    subgraph GENERATION ["Üretim & Doğrulama"]
        Rerank --> ContextBuilder[Yapılandırılmış XML Bağlamı\n[K1], [K2] Etiketleme]
        ContextBuilder --> LLM[Llama-3.3-70B\nGroq LPU Hızlandırma]
        LLM --> StreamSSE[Token-by-Token SSE Stream]
        LLM --> CitationGuard[Citation Engine\nDeterministik Atıf Doğrulama]
    end

    CitationGuard --> VerifiedResponse[Doğrulanmış Kaynaklar &\nHalüsinasyonsuz Nihai Yanıt]
    VerifiedResponse --> User
```

---

## 📸 Arayüz ve Görseller

|                 Ana Sayfa & Hero Karşılama                 |                      Hukuk Alanları ve Modüller                      |
| :--------------------------------------------------------: | :------------------------------------------------------------------: |
| ![Ana Sayfa Hero](assets/screenshots/01_anasayfa_hero.png) | ![Hukuk Alanları](assets/screenshots/03_anasayfa_hukuk_alanlari.png) |

|                Sohbet ve Hukuki Asistan Görünümü                 |              Metrikler ve Başarı Göstergeleri              |
| :--------------------------------------------------------------: | :--------------------------------------------------------: |
| ![Chatbot Ekranı](assets/images/lawagent_chatbot_screenshot.png) | ![Metrikler](assets/screenshots/02_anasayfa_metrikler.png) |

|                         Uygulama Alanları                         |                   Akademik Poster Özeti                   |
| :---------------------------------------------------------------: | :-------------------------------------------------------: |
| ![Uygulama Alanları](assets/screenshots/08_uygulama_alanlari.png) | ![Poster Özeti](assets/images/poster_preview_with_qr.png) |

---

## 🚀 Hızlı Başlangıç

### 1. Ön Koşullar

- **Python 3.10+**
- **Node.js 18+**
- **Groq API Anahtarı:** [console.groq.com](https://console.groq.com) üzerinden temin edilebilir.
- **Qdrant Vektör Veritabanı:** Yerel Docker veya Qdrant Cloud.
- **Python:** 3.10 veya 3.11
- **Node.js:** 18.x veya 20.x
- **Groq API Anahtarı:** [Groq Console](https://console.groq.com) üzerinden ücretsiz temin edilebilir.
- **Qdrant (Opsiyonel):** Yerel Docker konteyneri veya Qdrant Cloud. _(Yerel modda embedded disk depolama desteklenir)._

---

### 2. Backend Kurulumu ve Başlatılması

### 2. Ortam Değişkenlerinin Hazırlanması

Kök dizinde veya `BACKEND/` altında bir `.env` dosyası oluşturun:

```bash
cp .env.example .env
```

`.env` içeriğini düzenleyin:

```env
# LLM Sağlayıcısı
GROQ_API_KEY=gsk_your_groq_api_key_here

# Vektör Veritabanı (Docker kullanıyorsanız)
QDRANT_URL=http://localhost:6333
# Docker olmadan yerel disk üzerinde çalıştırmak için:
# QDRANT_STORAGE=./src/data/qdrant_storage

# Sunucu ve Güvenlik
ENV=development
PORT=7860
SESSION_SECRET=lawagent-super-secret-key-min-32-chars
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

---

### 3. Backend Kurulumu ve Çalıştırma

```bash
# 1. Backend dizinine geçin
cd BACKEND

# 1. Sanal ortamı hazırlayın
# 2. Python sanal ortamını oluşturun ve aktif edin
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/Mac: source .venv/bin/activate
# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# Linux / macOS:
source .venv/bin/activate

# 2. Bağımlılıkları yükleyin
# 3. Bağımlılıkları yükleyin
pip install --upgrade pip
pip install -r requirements.txt

# 3. Ortam değişkenlerini ayarlayın
cp .env.example .env
# .env dosyasına GROQ_API_KEY ve varsa QDRANT_URL bilgilerinizi ekleyin.
# 4. Sunucuyu Başlatın
# Seçenek A: FastAPI API Sunucusu (Önerilen)
python main.py --api --reload

# 4. Sunucuyu başlatın
python main.py --api
# veya interaktif CLI modunda test etmek için:
# Seçenek B: Terminal İnteraktif Soru-Cevap (Hızlı Test)
python main.py --interactive
```

Backend varsayılan olarak `http://localhost:7860` üzerinde çalışır. Swagger API dokümantasyonuna `http://localhost:7860/docs` adresinden ulaşabilirsiniz.

---

### 3. Frontend Kurulumu ve Başlatılması

### 4. Frontend Kurulumu ve Çalıştırma

Yeni bir terminal penceresinde:
Yeni bir terminal sekmesi açın:

```bash
# 1. Frontend dizinine geçin
cd FRONTEND

# 1. Bağımlılıkları yükleyin
# 2. Bağımlılıkları yükleyin
npm install

# 2. Geliştirme sunucusunu başlatın
# 3. Geliştirme sunucusunu başlatın
npm run dev
```

Arayüze `http://localhost:5173` adresinden erişebilirsiniz.
Tarayıcınızda `http://localhost:5173` adresine giderek arayüzü kullanabilirsiniz.

---

### 5. Docker ile Tek Komutla Çalıştırma

Docker ve Docker Compose kullanarak tüm sistemi saniyeler içinde ayağa kaldırabilirsiniz:

```bash
cd BACKEND
docker-compose up -d --build
```

---

## 📡 API ve Uç Noktalar

| Metot  | Uç Nokta                  | Açıklama                                                       |
| :----- | :------------------------ | :------------------------------------------------------------- |
| `GET`  | `/health`                 | Sunucu sağlık durumu ve versiyon kontrolü                      |
| `POST` | `/ask`                    | Tek seferlik senkron hukuki soru yanıtlama                     |
| `POST` | `/ask/stream`             | Server-Sent Events (SSE) ile token akışlı canlı yanıt          |
| `POST` | `/admin/auth/login`       | Yönetici oturum açma (OAuth / Local)                           |
| `GET`  | `/admin/documents`        | İndekslenmiş mevzuat ve belge listesi                          |
| `POST` | `/admin/documents/upload` | Yeni mevzuat veya büro dokümanı yükleme & embedding            |
| `GET`  | `/admin/rag/config`       | Aktif RAG parametrelerini okuma                                |
| `PUT`  | `/admin/rag/config`       | RAG parametrelerini (k, alpha, temperature) dinamik güncelleme |

### Örnek `/ask` İstek Gövdesi:

```json
{
  "query": "Kiracı kirasını ödemezse ev sahibi tahliye davasını ne zaman açabilir?",
  "session_id": "user-sess-101",
  "k": 5
}
```

### Örnek Yanıt:

```json
{
  "query": "Kiracı kirasını ödemezse...",
  "answer": "Türk Borçlar Kanunu'nun 315. maddesi uyarınca [K1], kiracının kira bedelini ifa etmemesi durumunda...",
  "sources": [
    {
      "key": "K1",
      "kanun": "Türk Borçlar Kanunu",
      "madde": "Madde 315",
      "baslik": "Temerrüt nedeniyle fesih",
      "text": "Kiracı, kiralananın tesliminden sonra muaccel olan kira bedelini..."
    }
  ],
  "intent": "yukumluluk_sorgusu",
  "domain": "borclar_hukuku",
  "sure_ms": 1420
}
```

---

## 🧪 Test ve Kalite Güvencesi

Proje, kapsamlı birim ve entegrasyon test takımıyla donatılmıştır. Testler gerçek LLM veya harici veritabanı bağımlılığı olmadan izole ortamlarda (mock fixtures) çalıştırılabilir:

```bash
cd BACKEND

# Kod stili ve lint kontrolü (Ruff)
ruff check .

# Tüm testleri çalıştırma
pytest tests/ -v

# Sadece atıf ve halüsinasyon testlerini çalıştırma
pytest tests/test_citation_engine.py tests/test_hallucination_validator.py -v
```

---

## 📦 Proje Dizin Yapısı

```text
Bitirme-projesi/
├── BACKEND/                        # Python Backend Katmanı
│   ├── config/                     # settings.py & embedding_models.py
│   ├── core/                       # logging.py & exceptions.py
│   ├── infrastructure/             # groq_client.py & qdrant_client.py
│   ├── services/                   # prompts.py & reranker.py
│   ├── api/                        # schemas.py & app.py (FastAPI)
│   ├── src/                        # Çekirdek RAG motoru (retriever, generator, legal_intent)
│   ├── main.py                     # Kanonik giriş noktası
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── requirements.txt
├── assets/                          # Medya ve görsel varlıklar
│   ├── docs/                        # Tez dokümanı ve yönergeler
│   ├── images/                      # Logolar, chatbot ekranları ve QR görselleri
│   ├── presentation/                # Akademik poster ve sunum dosyaları (.pptx)
│   └── screenshots/                 # Arayüz ve yönetim paneli ekran görüntüleri
│
├── FRONTEND/                       # React 18 + Vite + Tailwind v4 Web Arayüzü
├── BACKEND/                         # Python FastAPI & RAG Motoru
│   ├── api/                         # FastAPI uygulaması, rotalar ve Pydantic şemaları
│   │   ├── app.py                   # Uygulama fabrikası ve middleware tanımları
│   │   └── schemas.py               # Request/Response veri modelleri
│   ├── core/                        # Merkezi loglama ve istisna yönetimi
│   ├── infrastructure/              # Groq API ve Qdrant client sarmalayıcıları
│   ├── retrieval/                   # BAAI Cross-Encoder yeniden sıralayıcı (reranker.py)
│   ├── services/                    # Prompt şablonları ve servis katmanları
│   ├── src/                         # Çekirdek Hukuk & RAG Algoritmaları
│   │   ├── admin/                   # Yönetici paneli arka uç rotaları ve CMS servisi
│   │   ├── config/                  # Pydantic tabanlı dinamik settings.py
│   │   ├── pipeline/                # Doküman chunking, embedding ve ingestion hatları
│   │   ├── citation_engine.py       # Deterministik [K1], [K2] atıf doğrulayıcısı
│   │   ├── embedder.py              # Mürşit embedding vektörleştirme motoru
│   │   ├── generator.py             # Groq Llama-3.3 prompt & yanıt orkestrasyonu
│   │   ├── legal_intent.py          # Sıfır gecikmeli hukuki niyet ve sıfat tespit modülü
│   │   ├── legal_normalizer.py      # Mevzuat isimleri kanonikleştirici ve temizleyici
│   │   ├── query_processor.py       # Hukuki sorgu genişletme ve terim temizliği
│   │   ├── retriever.py             # Hibrit arama (Mürşit + BM25+ + Density-Aware Alpha)
│   │   └── scope_checker.py         # Kapsam dışı sorgu süzgeci
│   ├── tests/                       # Pytest test suitleri (API, Citation, Eval)
│   ├── Dockerfile                   # Üretim ortamı konteyner tarifi
│   ├── docker-compose.yml           # Backend + Qdrant orkestrasyonu
│   └── main.py                      # CLI & API merkezi çalıştırma noktası
│
├── FRONTEND/                        # React 18 + Vite + Tailwind v4 Web Arayüzü
│   ├── src/
│   │   ├── app/pages/              # Web sayfaları (Home, Admin, Blog, vb.)
│   │   ├── themes/                 # Hallmark çoklu tema sistemi
│   │   └── config/                 # Multi-tenant yapılandırması
│   └── package.json
│   │   ├── admin/                   # Admin doküman ve scraping bileşenleri (ChunkViewer, vb.)
│   │   ├── app/                     # Sayfalar (HomePage, PracticeAreas, AdminDashboard, vb.)
│   │   ├── styles/                  # Tailwind v4 stil tanımları ve tema token'ları
│   │   ├── themes/                  # Hallmark Tema Motoru (Lumen, Cobalt, Carnival, Grid, Hum)
│   │   └── main.tsx                 # React giriş noktası
│   ├── package.json                 # Node bağımlılıkları
│   └── vite.config.ts               # Vite & Tailwind yapılandırması
│
├── docs/                           # Sistem ve Mimari Dokümantasyonu
│   ├── uptime-monitoring.md        # Uptime ve Keep-Alive izleme rehberi
│   └── retrieval_mimarisi_kapsamli.md # Kapsamlı RAG mimarisi teknik dokümanı
│
├── .github/workflows/              # HF Space 7/24 Keep-Alive iş akışı
├── .env.example                    # Örnek ortam değişkenleri
└── .gitignore                      # Git takip kuralları
├── .github/workflows/               # GitHub Actions CI & HF Space Keep-Alive iş akışları
├── .env.example                     # Çevre değişkenleri örnek şablonu
└── README.md                        # Proje ana dokümantasyonu
```

---

## 📚 Dokümantasyon

## 🎓 Akademik Bilgiler ve Katkıda Bulunanlar

- [Kapsamlı Retrieval ve RAG Mimarisi](docs/retrieval_mimarisi_kapsamli.md): Hybrid retrieval, density-aware alpha, Cross-Encoder reranking ve deterministik atıf motoru detayları.
- [Uptime & Keep-Alive Monitoring](docs/uptime-monitoring.md): Hugging Face Spaces sunucusunun 7/24 uyanık ve kesintisiz tutulması için GitHub Actions izleme rehberi.

* **Geliştirici:** Halil Erdoğan (Öğrenci No: 427623)
* **Tür:** Bilgisayar Mühendisliği Lisans Bitirme Tezi
* **Destekleyen / İlgili Kurum:** TÜBİTAK Üniversite Öğrencileri Araştırma Projeleri Programı
* **Tez & Sunum Materyalleri:** [assets/presentation/](assets/presentation/) ve [assets/docs/](assets/docs/) dizinlerinde yer almaktadır.

---

## 📄 Lisans

Bu proje Bitirme Projesi kapsamında geliştirilmiştir.

Bu proje akademik araştırma ve eğitim amaçlı geliştirilmiştir. Tüm hakları saklıdır. Ticari kullanımlar için lütfen proje sahibiyle iletişime geçiniz.
