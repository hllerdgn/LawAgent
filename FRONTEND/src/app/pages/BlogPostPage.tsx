import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, Sparkles, Tag } from 'lucide-react';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { sanitizeHtml } from '../lib/sanitizeHtml';
import { fetchPublicBlogPost } from '../../api/contentApi';

interface PostView {
  title: string;
  date: string;
  readTime: string;
  category: string;
  author: string;
  image: string;
  content: string;
}

const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=1200';

const DEFAULT_POSTS_BY_SLUG: Record<string, PostView> = {
  'ticaret-hukukunda-sik-karsilasilan-sorunlar': {
    title: 'ticaret hukukunda sık karşılaşılan uyuşmazlıklar ve çözüm yolları',
    date: '15 Ocak 2025',
    readTime: '5 dk okuma',
    category: 'TTK · TİCARET',
    author: 'LawAgent AI Ekibi',
    image: DEFAULT_IMAGE,
    content: `
      <p>Ticari faaliyetler yürütürken işletmeler birçok hukuki risk ve sözleşmesel uyuşmazlıkla karşılaşabilir. 6102 Sayılı Türk Ticaret Kanunu (TTK) kapsamında, işletmelerin hak kaybına uğramaması için dikkat etmesi gereken temel hususları derledik.</p>
      <h3>1. Şirket Ortakları Arasındaki Uyuşmazlıklar</h3>
      <p>Şirket ortakları arasında yönetim hakkı, kâr payı dağıtımı ve sermaye artırımı konularında yaşanan uyuşmazlıklar, işletmenin sürekliliğini tehdit edebilir. Esas sözleşme ve hissedarlar sözleşmesinin (SHA) profesyonelce hazırlanması en etkili korumadır.</p>
      <h3>2. Ticari Sözleşme İhlalleri ve Cezai Şartlar</h3>
      <p>Tedarik, bayilik ve hizmet sözleşmelerinde tarafların edimlerini zamanında ifa etmemesi sıkça karşılaşılan bir sorundur. Mücbir sebep, cezai şart ve yetkili mahkeme şartlarının açıkça düzenlenmesi önem taşır.</p>
      <h3>3. Ticari Alacakların Tahsili ve İcra Süreçleri</h3>
      <p>Zamanında tahsil edilemeyen cari hesap alacakları nakit akışını bozar. Çek ve bono gibi kambiyo senetlerine dayalı takipler ile yazılı delil başlangıcı hızlı sonuç verir.</p>
    `,
  },
  'is-sozlesmesi-feshi-haklarinizi-bilin': {
    title: 'iş sözleşmesi feshi ve kıdem tazminatı hakları',
    date: '10 Ocak 2025',
    readTime: '6 dk okuma',
    category: 'TBK · İŞ',
    author: 'LawAgent AI Ekibi',
    image: DEFAULT_IMAGE,
    content: `
      <p>İş sözleşmesinin işveren veya işçi tarafından feshedilmesi halinde 4857 Sayılı İş Kanunu ve 6098 Sayılı Türk Borçlar Kanunu (TBK) kapsamında doğan haklar, fesih türüne ve kıdem süresine göre değişiklik gösterir.</p>
      <h3>1. Geçerli ve Haklı Nedenle Fesih Ayrımı</h3>
      <p>İşverenin haklı neden olmaksızın yaptığı fesihlerde işçinin kıdem ve ihbar tazminatı hakkı doğar. Ayrıca 30 ve üzeri işçi çalıştıran işyerlerinde en az 6 ay kıdemi bulunan işçi, işe iade davası açma hakkına sahiptir.</p>
      <h3>2. İhbar Süreleri ve İhbar Tazminatı</h3>
      <p>Belirsiz süreli iş sözleşmelerinde çalışma süresine göre 2 haftadan 8 haftaya kadar bildirim süresi tanınması zorunludur. Bu süreye uyulmaması halinde ihbar tazminatı ödenir.</p>
      <h3>3. Zorunlu Arabuluculuk Süreci</h3>
      <p>İşe iade, kıdem, ihbar tazminatı ve fazla mesai alacakları için dava açmadan önce arabuluculuğa başvuru dava şartıdır. Fesih bildiriminden itibaren 1 ay içinde arabulucuya başvurulmalıdır.</p>
    `,
  },
  'tuketici-haklarinda-yeni-duzenlemeler': {
    title: '6502 sayılı tkhk kapsamında tüketici hakları rehberi',
    date: '5 Ocak 2025',
    readTime: '4 dk okuma',
    category: 'TKHK · TÜKETİCİ',
    author: 'LawAgent AI Ekibi',
    image: DEFAULT_IMAGE,
    content: `
      <p>6502 Sayılı Tüketicinin Korunması Hakkında Kanun (TKHK), tüketicilere ayıplı mal ve hizmetlere karşı güçlü seçimlik haklar ve mesafeli sözleşmelerde koşulsuz cayma imkânı tanır.</p>
      <h3>1. Ayıplı Mal Karşısında Seçimlik Haklar</h3>
      <p>Tüketici; bedel iadesi, ayıp oranında bedel indirimi, ücretsiz onarım veya ayıpsız misli ile değişim haklarından birini seçebilir. Satıcı tüketicinin tercihini yerine getirmekle yükümlüdür.</p>
      <h3>2. Mesafeli Satışlarda Cayma Hakkı</h3>
      <p>İnternetten veya uzaktan iletişim araçlarıyla yapılan alışverişlerde tüketici, malın tesliminden itibaren 14 gün içinde hiçbir gerekçe göstermeksizin ve cezai şart ödemeksizin sözleşmeden cayabilir.</p>
    `,
  },
};

const FALLBACK_POST = DEFAULT_POSTS_BY_SLUG['ticaret-hukukunda-sik-karsilasilan-sorunlar'];

function findLocalPost(slug: string | undefined): PostView | null {
  if (!slug) return null;
  try {
    const saved = localStorage.getItem('lawagent_blog_posts');
    if (saved) {
      const posts = JSON.parse(saved);
      const found = posts.find((p: any) => p.slug === slug || p.id === slug);
      if (found) {
        return {
          title: found.title,
          date: found.date || 'Bugün',
          readTime: '5 dk okuma',
          category: found.category || 'Mevzuat Hukuku',
          author: 'LawAgent AI Ekibi',
          image: found.image || DEFAULT_IMAGE,
          content:
            found.content ||
            `<p>${found.excerpt || `${found.title} hakkında detaylı bilgi ve hukuki analiz rehberi.`}</p>`,
        };
      }
    }
  } catch {
    // localStorage okuma hatası yoksayılır
  }
  return DEFAULT_POSTS_BY_SLUG[slug] ?? null;
}

export function BlogPostPage() {
  const { slug } = useParams();

  const [post, setPost] = useState<PostView>(() => findLocalPost(slug) ?? FALLBACK_POST);

  useEffect(() => {
    let cancelled = false;
    const localMatch = findLocalPost(slug);
    if (localMatch) {
      setPost(localMatch);
    }

    if (slug) {
      fetchPublicBlogPost(slug)
        .then((remote) => {
          if (cancelled || !remote) return;
          setPost({
            title: remote.title,
            date: remote.created_at
              ? new Date(remote.created_at).toLocaleDateString('tr-TR', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })
              : 'Bugün',
            readTime: '5 dk okuma',
            category: remote.category || 'MEVZUAT · İNCELEME',
            author: 'LawAgent AI Ekibi',
            image: DEFAULT_IMAGE,
            content:
              remote.content ||
              `<p>${remote.excerpt || `${remote.title} hakkında detaylı bilgi ve hukuki analiz rehberi.`}</p>`,
          });
        })
        .catch(() => {
          // Backend'de yoksa localStorage / DEFAULT_POSTS_BY_SLUG ile devam edilir
        });
    }

    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <div
      className="w-full antialiased"
      style={{
        backgroundColor: 'var(--color-paper)',
        color: 'var(--color-ink)',
        fontFamily: 'var(--font-body)',
      }}
    >
      {/* Hallmark Prose Kuralları — tema tokenlarına bağlı */}
      <style>{`
        .hallmark-prose p {
          color: var(--color-ink-2);
          line-height: var(--leading-body);
          margin-top: 1.15em;
          margin-bottom: 1.15em;
          font-size: var(--text-lg);
        }
        .hallmark-prose h2,
        .hallmark-prose h3,
        .hallmark-prose h4 {
          font-family: var(--font-display);
          font-style: normal;
          font-weight: 400;
          color: var(--color-ink);
          letter-spacing: var(--tracking-tight);
          line-height: var(--leading-snug);
          margin-top: 2em;
          margin-bottom: 0.65em;
        }
        .hallmark-prose h2 { font-size: var(--text-3xl); }
        .hallmark-prose h3 { font-size: var(--text-2xl); }
        .hallmark-prose ul,
        .hallmark-prose ol {
          color: var(--color-ink-2);
          padding-left: 1.4rem;
          margin: 1rem 0;
        }
        .hallmark-prose li {
          margin: 0.4rem 0;
          line-height: var(--leading-body);
        }
        .hallmark-prose blockquote {
          border-left: 2px solid var(--color-accent);
          padding-left: 1rem;
          color: var(--color-ink-2);
          margin: 1.5rem 0;
        }
      `}</style>

      {/* Page Hero */}
      <section
        style={{
          background: `
            linear-gradient(var(--rule-blueprint) 1px, transparent 1px) 0 0 / 48px 48px,
            linear-gradient(90deg, var(--rule-blueprint) 1px, transparent 1px) 0 0 / 48px 48px,
            var(--color-paper)
          `,
          paddingTop: 'var(--space-11)',
          paddingBottom: 'var(--space-9)',
          borderBottom: '1px solid var(--color-rule)',
        }}
      >
        <div className="lumen-shell">
          <div className="max-w-3xl mx-auto">
            <Link
              to="/blog"
              className="inline-flex items-center gap-2 text-xs font-mono transition-colors mb-6"
              style={{ color: 'var(--color-muted)', textDecoration: 'none' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>blog listesine dön</span>
            </Link>

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono mb-5">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1"
                style={{
                  backgroundColor: 'var(--color-paper-2)',
                  border: '1px solid var(--color-rule)',
                  borderRadius: 'var(--radius-pill)',
                  color: 'var(--color-accent)',
                }}
              >
                <Tag className="w-3 h-3" />
                {post.category}
              </span>
              <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--color-muted)' }}>
                <Calendar className="w-3.5 h-3.5" />
                {post.date}
              </span>
              <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--color-muted)' }}>
                <Clock className="w-3.5 h-3.5" />
                {post.readTime}
              </span>
            </div>

            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontStyle: 'normal',
                fontWeight: 400,
                fontSize: 'var(--text-4xl)',
                lineHeight: 'var(--leading-tight)',
                letterSpacing: 'var(--tracking-display)',
                color: 'var(--color-ink)',
                overflowWrap: 'anywhere',
              }}
            >
              {post.title}
            </h1>

            <div className="flex items-center gap-3 pt-5">
              <div
                className="w-8 h-8 flex items-center justify-center font-mono font-semibold text-xs"
                style={{
                  backgroundColor: 'var(--color-paper-2)',
                  border: '1px solid var(--color-rule)',
                  borderRadius: 'var(--radius-pill)',
                  color: 'var(--color-accent)',
                }}
              >
                LA
              </div>
              <span className="text-xs font-mono" style={{ color: 'var(--color-ink-2)' }}>
                {post.author}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Cover Image */}
      <section
        style={{
          paddingTop: 'var(--space-8)',
          paddingBottom: 'var(--space-8)',
          borderBottom: '1px solid var(--color-rule)',
          backgroundColor: 'var(--color-paper)',
        }}
      >
        <div className="lumen-shell">
          <div className="max-w-4xl mx-auto">
            <div
              className="relative h-72 sm:h-96 overflow-hidden"
              style={{
                borderRadius: 'var(--radius-xl)',
                border: '1px solid var(--color-rule)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <ImageWithFallback
                src={post.image}
                alt={post.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Article Content */}
      <section
        style={{
          paddingTop: 'var(--space-9)',
          paddingBottom: 'var(--space-11)',
          backgroundColor: 'var(--color-paper)',
        }}
      >
        <div className="lumen-shell">
          <div className="max-w-3xl mx-auto">
            <div
              className="hallmark-prose max-w-none"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.content) }}
            />

            {/* AI Assistant Banner */}
            <div
              className="mt-12 p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
              style={{
                backgroundColor: 'var(--color-paper-2)',
                border: '1px solid var(--color-rule)',
                borderRadius: 'var(--radius-xl)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <div>
                <h4
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontStyle: 'normal',
                    fontWeight: 400,
                    fontSize: 'var(--text-2xl)',
                    color: 'var(--color-ink)',
                    marginBottom: '0.25rem',
                  }}
                >
                  Bu konuda aklınıza takılan bir soru mu var?
                </h4>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--color-ink-2)' }}>
                  LawAgent AI asistanına bu makale veya ilgili kanun maddeleri hakkında soru sorabilirsiniz.
                </p>
              </div>
              <button
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('toggle-chatbot'));
                }}
                className="font-mono font-medium text-xs px-5 py-3 flex-shrink-0 inline-flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--color-accent)',
                  color: 'var(--color-paper)',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                }}
              >
                <Sparkles className="w-4 h-4" />
                <span>AI Asistana Sor</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
