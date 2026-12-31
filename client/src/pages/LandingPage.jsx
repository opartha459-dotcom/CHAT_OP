import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { prefersReducedMotion } from '../utils/gsapAnimations';

gsap.registerPlugin(ScrollTrigger, useGSAP);
import {
  ShieldCheck,
  Zap,
  Lock,
  Users,
  Smartphone,
  Download,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Video,
  Globe,
  MessageSquare,
  BarChart3,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Shield,
  Activity,
  Share2,
  Mic,
  Smile,
  Paperclip,
  CheckCheck,
  Cpu,
  Fingerprint,
  Radio,
  Layers,
  Terminal,
  HelpCircle,
  Key,
  PhoneCall,
  Volume2,
  Check
} from 'lucide-react';
import { PulseLogo } from '../components/common/PulseLogo';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_LANDING_CONFIG,
  HeroBlendedImage,
  STAT_THEMES,
  STATS_WRAPPER_THEMES,
  GRID_COLOR_PRESETS,
  getGridStyles,
  getBoxGlowClass,
  getTextGlowStyle
} from '../components/admin/LandingCmsTab';
import { SocialBrandIcon } from '../components/common/SocialBrandIcon';
import { BorderBeam } from '../components/common/BorderBeam';
import { NumberTicker } from '../components/common/NumberTicker';
import { AnimatedShinyBadge } from '../components/common/AnimatedShinyBadge';
import { SpotlightCard } from '../components/common/SpotlightCard';

const ICON_MAP = {
  Lock: Lock,
  Zap: Zap,
  Users: Users,
  Video: Video,
  ShieldCheck: ShieldCheck,
  Smartphone: Smartphone,
  Globe: Globe,
  Sparkles: Sparkles,
  MessageSquare: MessageSquare,
  BarChart3: BarChart3
};

const renderIcon = (iconName, className = 'w-5 h-5') => {
  const IconComp = ICON_MAP[iconName] || Zap;
  return <IconComp className={className} />;
};

const QUANTIX_FAQS = [
  {
    q: 'How does client-side End-to-End Encryption (E2EE) work?',
    a: 'Your messages and call sessions are encrypted directly on your local device using standard Web Crypto API with AES-256-GCM. The encryption keys never leave your browser, meaning the backend servers, database, and internet service providers only ever transmit opaque, mathematically unbreakable ciphertext.'
  },
  {
    q: 'Can the database administrator or server read my conversations?',
    a: 'No. The backend operates on a strict zero-knowledge architecture. Without your device private keys, stored payloads in MongoDB are meaningless cryptographic blobs. Even in the event of an infrastructure compromise, your plaintext remains mathematically protected.'
  },
  {
    q: 'Are peer-to-peer (P2P) voice and video calls encrypted?',
    a: 'Yes. Voice and video streams establish direct WebRTC peer-to-peer connections secured by DTLS-SRTP encryption. Audio and video packets stream directly between call participants without relaying through centralized media servers whenever possible.'
  },
  {
    q: 'Can I export my chat history and account data?',
    a: 'Absolutely. PulseChat includes built-in GDPR compliant data portability. You can export complete, unredacted transcripts in HTML, JSON, or plain text formats, or perform instant cryptographic shredding to purge your data permanently.'
  },
  {
    q: 'Is there a limit on group size or file attachment transfers?',
    a: 'No artificial caps. You can create public or private channels, assign granular administrative privileges (Owners, Admins, Members), and securely upload images, voice notes, audio files, and documents with client-side thumbnail generation.'
  }
];

export const LandingPage = () => {
  const { user, isAuthenticated } = useAuth();
  const [config, setConfig] = useState(DEFAULT_LANDING_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const { socket } = useSocket();

  // Quantix interactive tabs state in Hero Showcase
  const [activeShowcaseTab, setActiveShowcaseTab] = useState('chat'); // 'chat' | 'call' | 'security'
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  // Modern scroll-driven open & close kinetic animation for bottom signature
  const [footerScrollFactor, setFooterScrollFactor] = useState(0);
  const footerSignatureRef = useRef(null);
  const pageRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      if (!footerSignatureRef.current) return;
      const rect = footerSignatureRef.current.getBoundingClientRect();
      const windowHeight = window.innerHeight || document.documentElement.clientHeight;
      // Calculate scroll progress [0 -> 1] as signature banner scrolls up into the viewport
      const distFromBottom = windowHeight - rect.top;
      const progress = Math.max(0, Math.min(1, distFromBottom / (windowHeight * 0.75)));
      setFooterScrollFactor(progress);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    let active = true;

    const fetchConfig = async () => {
      try {
        const res = await fetch('/api/system/landing');
        if (res.ok) {
          const data = await res.json();
          if (active && data.success && data.landingPageConfig) {
            setConfig({
              ...DEFAULT_LANDING_CONFIG,
              ...data.landingPageConfig,
              hero: {
                ...DEFAULT_LANDING_CONFIG.hero,
                ...(data.landingPageConfig.hero || {}),
                gradientCustomColors: {
                  ...DEFAULT_LANDING_CONFIG.hero.gradientCustomColors,
                  ...(data.landingPageConfig.hero?.gradientCustomColors || {})
                }
              },
              announcementBadge: {
                ...DEFAULT_LANDING_CONFIG.announcementBadge,
                ...(data.landingPageConfig.announcementBadge || {})
              },
              previewSection: {
                ...DEFAULT_LANDING_CONFIG.previewSection,
                ...(data.landingPageConfig.previewSection || {})
              },
              animations: {
                ...DEFAULT_LANDING_CONFIG.animations,
                ...(data.landingPageConfig.animations || {})
              },
              footer: {
                ...DEFAULT_LANDING_CONFIG.footer,
                ...(data.landingPageConfig.footer || {})
              },
              socialLinks: Array.isArray(data.landingPageConfig.socialLinks)
                ? data.landingPageConfig.socialLinks
                : DEFAULT_LANDING_CONFIG.socialLinks,
              faqs: Array.isArray(data.landingPageConfig.faqs) && data.landingPageConfig.faqs.length > 0
                ? data.landingPageConfig.faqs
                : DEFAULT_LANDING_CONFIG.faqs,
              ctaBanner: {
                ...DEFAULT_LANDING_CONFIG.ctaBanner,
                ...(data.landingPageConfig.ctaBanner || {})
              }
            });
          }
        }
      } catch (err) {
        console.warn('Failed to load landing config, using defaults:', err);
      } finally {
        if (active) setLoaded(true);
      }
    };

    fetchConfig();

    return () => {
      active = false;
    };
  }, []);

  // Listen for real-time landing page updates from admin CMS
  useEffect(() => {
    if (!socket) return;

    const handleUpdate = (updatedConfig) => {
      if (updatedConfig) {
        setConfig((prev) => ({
          ...prev,
          ...updatedConfig,
          hero: { ...prev.hero, ...(updatedConfig.hero || {}) },
          announcementBadge: { ...prev.announcementBadge, ...(updatedConfig.announcementBadge || {}) },
          previewSection: { ...prev.previewSection, ...(updatedConfig.previewSection || {}) },
          animations: {
            ...DEFAULT_LANDING_CONFIG.animations,
            ...(prev.animations || {}),
            ...(updatedConfig.animations || {})
          },
          footer: { ...prev.footer, ...(updatedConfig.footer || {}) },
          socialLinks: Array.isArray(updatedConfig.socialLinks)
            ? updatedConfig.socialLinks
            : prev.socialLinks,
          faqs: Array.isArray(updatedConfig.faqs)
            ? updatedConfig.faqs
            : prev.faqs,
          ctaBanner: { ...prev.ctaBanner, ...(updatedConfig.ctaBanner || {}) }
        }));
      }
    };

    socket.on('system:landing_updated', handleUpdate);
    return () => {
      socket.off('system:landing_updated', handleUpdate);
    };
  }, [socket]);

  const {
    brandName = 'PulseChat',
    brandTagline = 'AES-256 E2EE',
    brandLogo,
    announcementBadge,
    hero,
    featuresBadge = 'Platform Architecture',
    featuresTitle = 'Built for security, engineered for scale.',
    featuresSubtitle = 'A modern bento architecture combining client-side Web Crypto, real-time Socket.IO, and peer-to-peer WebRTC calling.',
    features = [],
    highlightPoints = [],
    stats = [],
    previewSection,
    socialLinks = [],
    faqBadge = 'Architecture & Security',
    faqTitle = 'Frequently Asked Questions',
    faqSubtitle = 'Everything you need to know about our cryptographic model, data sovereignty, and WebRTC protocols.',
    faqs = [],
    ctaBanner,
    footer
  } = config;

  const hasHeroImage = Boolean(hero?.showHeroImage && hero?.heroImage);
  const activeSocialLinks = (socialLinks || []).filter((s) => s.enabled && s.url);

  // Dynamic Grid & Glow Engine
  const gridStyles = getGridStyles(
    config.gridColor || 'violet',
    config.gridCustomHex || '#a855f7',
    config.gridOpacity ?? 22
  );
  const isBoxGlow = config.boxGlow !== false;
  const boxGlowIntensity = config.boxGlowIntensity || 'medium';
  const boxGlowColor = config.boxGlowColor || 'auto';
  const isTextGlow = config.textGlow !== false;
  const textGlowIntensity = config.textGlowIntensity || 'medium';
  const textGlowColor = config.textGlowColor || 'auto';
  const textGlowStyle = getTextGlowStyle(isTextGlow, textGlowIntensity, textGlowColor);

  // Admin-controlled GSAP Animation settings
  const animCfg = {
    ...DEFAULT_LANDING_CONFIG.animations,
    ...(config.animations || {})
  };
  const animEnabled = animCfg.enabled !== false;
  const heroEffect = animCfg.heroEffect || 'scale-up';
  const scrollScaleEnabled = animCfg.scrollScaleEnabled !== false;
  const scrollScaleFrom = Math.max(0.85, Math.min(1, Number(animCfg.scrollScaleFrom ?? 0.94)));
  const parallaxEnabled = animCfg.parallaxEnabled !== false;
  const floatingGlowEnabled = animCfg.floatingGlowEnabled !== false;
  const hoverScaleEnabled = animCfg.hoverScaleEnabled !== false;
  const speedMultiplier = Math.max(0.5, Math.min(2, Number(animCfg.speedMultiplier ?? 1)));
  const staggerDelay = Math.max(0.02, Math.min(0.2, Number(animCfg.staggerDelay ?? 0.06)));

  useGSAP(
    () => {
      if (!loaded || !animEnabled) return;
      const reduced = prefersReducedMotion();
      if (reduced) return;

      const dur = (base) => base / speedMultiplier;

      // 1. Hero Entrance Animation (runs once when loaded, never collides with parallax)
      const heroEls = gsap.utils.toArray('[data-gsap-hero]');
      if (heroEls.length > 0 && heroEffect !== 'none') {
        const fromVars =
          heroEffect === 'zoom-out'
            ? { autoAlpha: 0, scale: 1.09, y: 18 }
            : heroEffect === 'fade-lift'
            ? { autoAlpha: 0, y: 42 }
            : { autoAlpha: 0, scale: 0.9, y: 28 };

        gsap.fromTo(
          heroEls,
          fromVars,
          {
            autoAlpha: 1,
            scale: 1,
            y: 0,
            duration: dur(0.9),
            stagger: staggerDelay,
            ease: 'power3.out',
            clearProps: 'transform,opacity,visibility'
          }
        );
      }

      // 2. Hero Showcase Scroll Parallax (dedicated wrapper, never cleared by entrance)
      if (parallaxEnabled) {
        gsap.utils.toArray('[data-gsap-parallax]').forEach((el) => {
          gsap.fromTo(
            el,
            { y: 24, scale: 0.96 },
            {
              y: -32,
              scale: 1.02,
              ease: 'none',
              scrollTrigger: {
                trigger: el,
                start: 'top 95%',
                end: 'bottom top',
                scrub: 0.7
              }
            }
          );
        });
      }

      // 3. Ambient Background Glows Continuous Scale Drift
      if (floatingGlowEnabled) {
        gsap.utils.toArray('[data-gsap-glow]').forEach((el, i) => {
          gsap.to(el, {
            scale: 1.16 + (i % 2) * 0.06,
            y: i % 2 === 0 ? 32 : -32,
            x: i % 2 === 0 ? -18 : 18,
            duration: dur(4.8 + i * 1.1),
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut'
          });
        });
      }

      // 4. Scroll-Triggered Scaling Reveals on Sections (bidirectional scrub)
      if (scrollScaleEnabled) {
        gsap.utils.toArray('[data-gsap-section]').forEach((sec) => {
          gsap.fromTo(
            sec,
            { opacity: 0.35, scale: scrollScaleFrom, y: 44 },
            {
              opacity: 1,
              scale: 1,
              y: 0,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: sec,
                start: 'top 95%',
                end: 'top 42%',
                scrub: 0.7
              }
            }
          );
        });

        // Stagger feature cards inside bento grid
        const cards = gsap.utils.toArray('[data-gsap-card]');
        if (cards.length > 0) {
          gsap.fromTo(
            cards,
            { opacity: 0.25, scale: Math.max(0.84, scrollScaleFrom - 0.04), y: 36 },
            {
              opacity: 1,
              scale: 1,
              y: 0,
              stagger: staggerDelay,
              ease: 'power2.out',
              clearProps: 'transform',
              scrollTrigger: {
                trigger: '#capabilities',
                start: 'top 90%',
                end: 'top 35%',
                scrub: 0.55
              }
            }
          );
        }
      }

      // Refresh ScrollTrigger after images/layout settle
      const refreshTimer = window.setTimeout(() => {
        ScrollTrigger.refresh();
      }, 250);
      return () => {
        window.clearTimeout(refreshTimer);
      };
    },
    {
      scope: pageRef,
      dependencies: [
        loaded,
        animEnabled,
        heroEffect,
        scrollScaleEnabled,
        scrollScaleFrom,
        parallaxEnabled,
        floatingGlowEnabled,
        speedMultiplier,
        staggerDelay
      ],
      revertOnUpdate: true
    }
  );

  return (
    <div
      ref={pageRef}
      style={gridStyles}
      className="min-h-screen bg-[#07050E] text-slate-100 flex flex-col items-center selection:bg-violet-600 selection:text-white relative overflow-x-hidden w-full font-sans antialiased"
    >
      {/* ================= QUANTIX FUTURISTIC AMBIENT CANVAS ================= */}
      {/* 1. Quantix Animated Cyber Grid */}
      {config.gridStyle !== 'dots' && config.gridStyle !== 'none' && (
        <div className="fixed inset-0 pointer-events-none quantix-animated-grid z-0" />
      )}

      {/* 2. Quantix Cyber Dot Matrix */}
      {config.gridStyle !== 'grid' && config.gridStyle !== 'none' && (
        <div className="fixed inset-0 pointer-events-none quantix-animated-dots z-0" />
      )}

      {/* 3. Quantix Sweeping Laser Scanline */}
      {config.gridScanline !== false && (
        <div className="quantix-laser-scanline fixed inset-x-0 h-48 pointer-events-none z-0" />
      )}

      {/* 4. Top Centered Quantum Spotlight with Breathing Glow Pulse */}
      {config.gridSpotlight !== false && (
        <div
          style={{
            background: 'radial-gradient(circle, var(--grid-spotlight-color, rgba(168, 85, 247, 0.3)) 0%, transparent 70%)'
          }}
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[1300px] h-[650px] rounded-full blur-[160px] pointer-events-none quantix-glow-pulse z-0"
        />
      )}

      {/* 5. Secondary Lateral Glow Beams */}
      {isBoxGlow && (
        <>
          <div data-gsap-glow className="absolute top-[850px] right-[-100px] w-[550px] h-[550px] bg-fuchsia-600/10 rounded-full blur-[200px] pointer-events-none z-0" />
          <div data-gsap-glow className="absolute top-[1700px] left-[-100px] w-[650px] h-[650px] bg-indigo-600/10 rounded-full blur-[220px] pointer-events-none z-0" />
        </>
      )}

      {/* ================= CLEAN MODERN FLOATING NAVBAR ================= */}
      <div className="sticky top-0 z-50 w-full px-4 sm:px-6 pt-3 sm:pt-4 flex justify-center">
        <header className="w-full max-w-6xl mx-auto h-16 px-5 sm:px-6 rounded-2xl border border-white/10 bg-[#0c081e]/80 backdrop-blur-xl shadow-lg shadow-black/50 flex items-center justify-between transition-all">
          {/* Brand Identity */}
          <Link to="/" className="group flex items-center space-x-2.5 transition hover:opacity-90">
            {brandLogo ? (
              <img
                src={brandLogo}
                alt={brandName}
                className="h-8 max-w-[130px] object-contain rounded-lg shadow-xs"
              />
            ) : (
              <PulseLogo size={34} iconOnly={true} animated={true} />
            )}
            {brandName === 'PulseChat' ? (
              <span className="text-base font-extrabold tracking-tight">
                <span className="text-indigo-400">Pulse</span>
                <span className="text-white">Chat</span>
              </span>
            ) : (
              <span className="text-base font-bold text-white tracking-tight">
                {brandName}
              </span>
            )}
          </Link>

          {/* Clean Centered Nav Links */}
          <nav className="hidden md:flex items-center space-x-7 text-xs font-medium text-slate-300">
            {features.length > 0 && (
              <a href="#capabilities" className="hover:text-white transition-colors duration-150 py-1">
                Capabilities
              </a>
            )}
            {previewSection?.enabled && (
              <a href="#showcase" className="hover:text-white transition-colors duration-150 py-1">
                Showcase
              </a>
            )}
            {activeSocialLinks.length > 0 && (
              <a href="#community" className="hover:text-white transition-colors duration-150 py-1">
                Community
              </a>
            )}
            <a href="#faq" className="hover:text-white transition-colors duration-150 py-1">
              Architecture FAQ
            </a>
          </nav>

          {/* Action CTAs */}
          <div className="flex items-center space-x-3 text-xs font-semibold">
            {isAuthenticated ? (
              <>
                {user?.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="px-3 py-1.5 rounded-xl text-violet-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition hidden sm:inline-flex items-center space-x-1.5 cursor-pointer shadow-xs"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-violet-400" />
                    <span>Admin</span>
                  </Link>
                )}
                <Link
                  to="/chat"
                  className="px-4.5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-semibold shadow-md shadow-violet-900/30 transition hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap flex items-center space-x-2 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Open Chat</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to={hero?.secondaryCtaLink || '/login'}
                  className="px-3.5 py-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/5 transition duration-150 font-medium"
                >
                  Sign In
                </Link>
                <Link
                  to={hero?.primaryCtaLink || '/register'}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-semibold shadow-md shadow-violet-900/30 transition hover:scale-[1.02] active:scale-[0.98] flex items-center space-x-1.5 cursor-pointer"
                >
                  <span>{hero?.primaryCtaText || 'Get Started'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </header>
      </div>

      {/* ================= MAIN QUANTIX PAGE BODY ================= */}
      <main className="flex-1 relative z-10 w-full flex flex-col items-center">
        {/* ================= 1. QUANTIX HERO SECTION ================= */}
        <section className="w-full max-w-6xl mx-auto px-6 pt-16 pb-16 md:pt-24 md:pb-24 flex flex-col items-center text-center">
          {/* Shimmer Announcement Pill */}
          {announcementBadge?.enabled && announcementBadge?.text && (
            <div data-gsap-hero className="mb-8 mx-auto">
              <AnimatedShinyBadge className="text-xs text-violet-200 font-medium shadow-xl hover:border-violet-400/70 transition-all cursor-pointer group">
                <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-ping shadow-[0_0_8px_#E879F9]" />
                {announcementBadge.link ? (
                  <a
                    href={announcementBadge.link}
                    className="hover:text-white flex items-center space-x-1.5"
                  >
                    <span>{announcementBadge.text}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-violet-400 group-hover:translate-x-1 transition-transform" />
                  </a>
                ) : (
                  <span>{announcementBadge.text}</span>
                )}
              </AnimatedShinyBadge>
            </div>
          )}

          {/* High-Impact Hero Headline */}
          <h1
            data-gsap-hero
            style={textGlowStyle}
            className="text-4xl sm:text-6xl lg:text-[76px] font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-[1.06] text-center"
          >
            <span className="bg-gradient-to-b from-white via-slate-100 to-violet-300 bg-clip-text text-transparent">
              {hero?.headline || 'Next-Generation Encrypted Real-Time Messaging.'}
            </span>
          </h1>

          {/* Subheadline with Quantix typography */}
          <p data-gsap-hero className="mt-7 text-base sm:text-lg md:text-xl text-violet-200/70 max-w-2xl mx-auto leading-relaxed font-normal text-center">
            {hero?.subheadline ||
              'Experience frictionless instant private chats, rich group collaboration, media sharing, and verifiable End-to-End Encryption with full data sovereignty.'}
          </p>

          {/* Dual Action Cluster */}
          <div data-gsap-hero className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 w-full max-w-lg mx-auto">
            {isAuthenticated ? (
              <>
                <Link
                  to="/chat"
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 hover:brightness-110 text-white font-bold text-sm shadow-xl shadow-violet-900/60 flex items-center justify-center space-x-2.5 transition hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <span>Open PulseChat Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {user?.role === 'admin' ? (
                  <Link
                    to="/admin"
                    className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-[#1A1331] hover:bg-[#251B42] border border-violet-800/40 text-violet-200 font-semibold text-sm flex items-center justify-center space-x-2 transition whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-violet-400" />
                    <span>Admin Control</span>
                  </Link>
                ) : (
                  <a
                    href="#capabilities"
                    className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-[#1A1331] hover:bg-[#251B42] border border-violet-800/40 text-violet-200 font-semibold text-sm flex items-center justify-center space-x-2 transition whitespace-nowrap cursor-pointer"
                  >
                    <span>Explore Architecture</span>
                  </a>
                )}
              </>
            ) : (
              <>
                <Link
                  to={hero?.primaryCtaLink || '/register'}
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 hover:brightness-110 text-white font-bold text-sm shadow-xl shadow-violet-900/60 flex items-center justify-center space-x-2.5 transition hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <span>{hero?.primaryCtaText || 'Create Free Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to={hero?.secondaryCtaLink || '/login'}
                  className="w-full sm:w-auto px-7.5 py-4 rounded-2xl bg-[#1A1331] hover:bg-[#251B42] border border-violet-800/40 text-violet-200 font-semibold text-sm flex items-center justify-center space-x-2 transition whitespace-nowrap cursor-pointer"
                >
                  <span>{hero?.secondaryCtaText || 'Launch Messenger'}</span>
                </Link>
              </>
            )}
          </div>

          {/* Trust Highlights Strip */}
          {highlightPoints && highlightPoints.length > 0 && (
            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-xs text-violet-300/80 font-medium mx-auto">
              {highlightPoints.map((pt, idx) => (
                <div
                  key={idx}
                  className="flex items-center space-x-2 bg-[#17102C]/90 px-3.5 py-1.5 rounded-full border border-violet-800/30 shadow-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>
          )}

          {/* ================= QUANTIX INTERACTIVE HERO SHOWCASE STAGE ================= */}
          <div data-gsap-parallax className="mt-14 w-full max-w-5xl mx-auto relative flex flex-col items-center will-change-transform">
            <div className="absolute -inset-4 bg-gradient-to-r from-violet-600/25 via-fuchsia-600/20 to-indigo-600/25 rounded-3xl blur-3xl pointer-events-none" />

            {hasHeroImage ? (
              <div id="community" className="relative w-full rounded-3xl overflow-hidden border border-violet-800/40 shadow-2xl bg-[#140D27] group">
                {animEnabled && <BorderBeam size={240} duration={9} colorFrom="#a78bfa" colorTo="#38bdf8" />}
                {/* Traffic Lights & Security Header of the Showcase Frame */}
                <div className="px-5 py-3 bg-[#130B24] border-b border-violet-900/40 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="w-3 h-3 rounded-full shrink-0 shadow-sm transition-transform hover:scale-110" style={{ backgroundColor: '#FF5F56', boxShadow: '0 0 8px rgba(255, 95, 86, 0.8)' }} />
                    <span className="w-3 h-3 rounded-full shrink-0 shadow-sm transition-transform hover:scale-110" style={{ backgroundColor: '#FFBD2E', boxShadow: '0 0 8px rgba(255, 189, 46, 0.8)' }} />
                    <span className="w-3 h-3 rounded-full shrink-0 shadow-sm transition-transform hover:scale-110" style={{ backgroundColor: '#27C93F', boxShadow: '0 0 8px rgba(39, 201, 63, 0.8)' }} />
                  </div>
                  <div className="flex items-center space-x-1.5 text-[10px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-0.5 rounded-full">
                    <Lock className="w-2.5 h-2.5" />
                    <span>{brandTagline || 'AES-256 E2EE VERIFIED'}</span>
                  </div>
                  <div className="flex items-center space-x-1.5 text-[10px] font-mono text-violet-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_6px_#34D399]" />
                    <span className="hidden sm:inline">Encrypted Session</span>
                  </div>
                </div>

                {/* The Unobstructed Hero Artwork */}
                <HeroBlendedImage hero={hero} />

                {/* Sleek Integrated Community Dock across bottom of the frame */}
                {activeSocialLinks.length > 0 && (
                  <div className="px-5 sm:px-6 py-3.5 bg-[#0E0820]/95 border-t border-violet-900/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center space-x-2 text-violet-300 font-mono text-[11px] font-semibold">
                      <Share2 className="w-3.5 h-3.5 text-violet-400" />
                      <span>Official Community & Network</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeSocialLinks.map((soc, idx) => (
                        <a
                          key={idx}
                          href={soc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-violet-600/30 border border-white/10 hover:border-violet-500/40 text-violet-200 hover:text-white text-xs font-medium flex items-center space-x-1.5 transition hover:scale-105"
                        >
                          <SocialBrandIcon
                            platform={soc.platform}
                            url={soc.url}
                            iconUrl={soc.iconUrl}
                            autoFetch={soc.autoFetch}
                            className="w-3.5 h-3.5"
                          />
                          <span>{soc.label || soc.platform}</span>
                          <ExternalLink className="w-3 h-3 text-violet-400" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Quantix High-Fidelity Interactive Dashboard Mockup */
              <div className="relative w-full rounded-3xl overflow-hidden border border-violet-800/40 shadow-2xl bg-[#120B24]/95 backdrop-blur-2xl text-left">
                {/* Showcase Top Window Bar with Switchable Mode Tabs */}
                <div className="px-5 py-3.5 bg-[#1A1233] border-b border-violet-800/40 flex flex-wrap items-center justify-between gap-3">
                  {/* Traffic Lights */}
                  <div className="flex items-center space-x-2">
                    <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: '#FF5F56', boxShadow: '0 0 8px rgba(255, 95, 86, 0.8)' }} />
                    <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: '#FFBD2E', boxShadow: '0 0 8px rgba(255, 189, 46, 0.8)' }} />
                    <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: '#27C93F', boxShadow: '0 0 8px rgba(39, 201, 63, 0.8)' }} />
                  </div>

                  {/* Interactive View Switchers (Quantix pattern) */}
                  <div className="flex items-center space-x-1 bg-[#100921] p-1 rounded-xl border border-violet-900/50 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setActiveShowcaseTab('chat')}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center space-x-1.5 ${activeShowcaseTab === 'chat'
                        ? 'bg-violet-600 text-white shadow-xs'
                        : 'text-violet-300/70 hover:text-white'
                        }`}
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Encrypted Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveShowcaseTab('call')}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center space-x-1.5 ${activeShowcaseTab === 'call'
                        ? 'bg-violet-600 text-white shadow-xs'
                        : 'text-violet-300/70 hover:text-white'
                        }`}
                    >
                      <Video className="w-3 h-3" />
                      <span>WebRTC Call</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveShowcaseTab('security')}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center space-x-1.5 ${activeShowcaseTab === 'security'
                        ? 'bg-violet-600 text-white shadow-xs'
                        : 'text-violet-300/70 hover:text-white'
                        }`}
                    >
                      <Lock className="w-3 h-3" />
                      <span>Security Handshake</span>
                    </button>
                  </div>

                  {/* Live Status indicator */}
                  <div className="flex items-center space-x-2 text-[10px] font-mono text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34D399]" />
                    <span>SOCKET STREAM 12ms</span>
                  </div>
                </div>

                {/* TAB 1: ENCRYPTED CHAT VIEW */}
                {activeShowcaseTab === 'chat' && (
                  <div className="grid grid-cols-1 md:grid-cols-12 min-h-[390px] animate-fadeIn">
                    {/* Left Sidebar Channels */}
                    <div className="hidden md:block md:col-span-4 border-r border-violet-900/30 bg-[#160E2E]/80 p-4 space-y-3">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-violet-400/60 px-2 font-bold">
                        Encrypted Channels
                      </div>

                      <div className="space-y-1.5">
                        <div className="p-2.5 rounded-xl bg-violet-600/30 border border-violet-500/40 flex items-center space-x-3 cursor-pointer">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-violet-600 to-fuchsia-600 flex items-center justify-center font-bold text-xs text-white shadow-sm shrink-0">
                            SG
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs text-white">Security Guild</span>
                              <span className="text-[9px] text-violet-400 font-mono">13:28</span>
                            </div>
                            <p className="text-[11px] text-violet-300/70 truncate">Key rotation verified ✓✓</p>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl hover:bg-violet-900/20 transition flex items-center space-x-3 cursor-pointer">
                          <div className="w-9 h-9 rounded-full bg-[#1F1735] border border-violet-900/40 flex items-center justify-center font-bold text-xs text-violet-300 shrink-0">
                            AL
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-xs text-violet-200">Alex Walker</span>
                              <span className="text-[9px] text-violet-400/60 font-mono">12:15</span>
                            </div>
                            <p className="text-[11px] text-violet-400/60 truncate">Sent AES encrypted voice note</p>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl hover:bg-violet-900/20 transition flex items-center space-x-3 cursor-pointer">
                          <div className="w-9 h-9 rounded-full bg-[#1F1735] border border-violet-900/40 flex items-center justify-center font-bold text-xs text-violet-300 shrink-0">
                            SO
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-xs text-violet-200">Sophia Chen</span>
                              <span className="text-[9px] text-violet-400/60 font-mono">10:40</span>
                            </div>
                            <p className="text-[11px] text-violet-400/60 truncate">DTLS P2P session active</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right Active Message Thread */}
                    <div className="md:col-span-8 p-5 sm:p-6 flex flex-col justify-between space-y-4 bg-[#120B24]/95">
                      <div className="flex items-center justify-between pb-3 border-b border-violet-900/30">
                        <div className="flex items-center space-x-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-violet-600 to-fuchsia-600 flex items-center justify-center text-xs font-bold text-white shadow-sm">
                            SG
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-xs text-white">Security Guild</span>
                              <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                AES-256 E2EE
                              </span>
                            </div>
                            <p className="text-[10px] text-violet-400 font-mono">5 peers verified • Zero plaintext logs</p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2 text-violet-400">
                          <Video className="w-4 h-4 hover:text-white transition cursor-pointer" />
                          <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        </div>
                      </div>

                      <div className="space-y-3.5 flex-1 py-1">
                        <div className="flex items-start space-x-2.5 max-w-md">
                          <div className="w-7 h-7 rounded-full bg-[#1F1735] border border-violet-900/40 text-[10px] font-bold text-violet-300 flex items-center justify-center shrink-0 mt-0.5">
                            AW
                          </div>
                          <div className="p-3.5 rounded-2xl rounded-tl-sm bg-[#1A1233] border border-violet-900/40 shadow-xs space-y-1">
                            <div className="flex items-center justify-between space-x-3">
                              <span className="text-[11px] font-bold text-violet-300">Alex Walker</span>
                              <span className="text-[9px] text-violet-400/60 font-mono">13:27</span>
                            </div>
                            <p className="text-xs text-slate-200 leading-relaxed">
                              Zero-knowledge Web Crypto key rotation completed. All incoming packets are encrypted directly on client browser threads. 🛡️
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start space-x-2.5 max-w-md ml-auto justify-end">
                          <div className="p-3.5 rounded-2xl rounded-tr-sm bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 text-white shadow-md shadow-violet-900/40 space-y-1 text-right">
                            <div className="flex items-center justify-end space-x-2">
                              <span className="text-[9px] text-violet-200/80 font-mono">13:28</span>
                              <span className="text-[11px] font-bold text-white">You</span>
                            </div>
                            <p className="text-xs leading-relaxed text-left">
                              Confirmed! Database only ever sees encrypted ciphertext. Full data sovereignty preserved. 🔒
                            </p>
                            <div className="flex items-center justify-end space-x-1 text-[10px] text-emerald-300 font-mono">
                              <span>Delivered</span>
                              <CheckCheck className="w-3.5 h-3.5 text-emerald-300 inline" />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2 text-[11px] text-violet-400/70 font-mono pt-1">
                          <div className="flex space-x-1">
                            <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                            <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                            <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce" />
                          </div>
                          <span>Sophia is typing encrypted message...</span>
                        </div>
                      </div>

                      <div className="p-2.5 bg-[#18112C] rounded-2xl border border-violet-800/40 flex items-center space-x-2.5">
                        <Paperclip className="w-4 h-4 text-violet-400 hover:text-white transition cursor-pointer shrink-0 ml-1" />
                        <input
                          type="text"
                          readOnly
                          value="Type encrypted message (AES-256-GCM)..."
                          className="bg-transparent border-none text-xs text-violet-300/60 focus:outline-none flex-1 font-mono cursor-default"
                        />
                        <Mic className="w-4 h-4 text-violet-400 hover:text-white transition cursor-pointer shrink-0" />
                        <div className="w-7 h-7 rounded-xl bg-violet-600 flex items-center justify-center text-white shadow-xs shrink-0 cursor-pointer">
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: WEBRTC CALL SHOWCASE */}
                {activeShowcaseTab === 'call' && (
                  <div className="p-6 sm:p-8 min-h-[390px] flex flex-col justify-between bg-gradient-to-b from-[#160E2E] to-[#110A22] animate-fadeIn">
                    <div className="flex items-center justify-between pb-4 border-b border-violet-900/30">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-2xl bg-violet-600/30 border border-violet-500/40 text-violet-300 flex items-center justify-center font-bold">
                          <Video className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-sm text-white">Quantum Call Session #842</span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              DTLS-SRTP P2P
                            </span>
                          </div>
                          <p className="text-xs text-violet-300/70">Ultra HD 1080p60 • Active Speaker Detection</p>
                        </div>
                      </div>
                      <div className="text-xs font-mono text-emerald-400 bg-[#1A1233] px-3 py-1.5 rounded-xl border border-violet-900/40">
                        00:14:32 • 48 kHz Opus
                      </div>
                    </div>

                    {/* Participant Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-6">
                      <div className="p-5 rounded-2xl bg-[#1D1438] border border-violet-700/50 flex flex-col items-center text-center space-y-3 relative overflow-hidden">
                        <span className="absolute top-2 right-2 text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          SPEAKING
                        </span>
                        <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-violet-600 to-fuchsia-600 flex items-center justify-center text-white font-bold text-lg shadow-lg ring-4 ring-violet-500/40 animate-pulse">
                          AW
                        </div>
                        <div>
                          <div className="font-bold text-xs text-white">Alex Walker</div>
                          <div className="text-[10px] text-violet-400 font-mono">Bitrate: 2.4 Mbps</div>
                        </div>
                      </div>

                      <div className="p-5 rounded-2xl bg-[#1A1133] border border-violet-900/30 flex flex-col items-center text-center space-y-3">
                        <div className="w-16 h-16 rounded-full bg-[#241A42] flex items-center justify-center text-violet-300 font-bold text-lg">
                          SC
                        </div>
                        <div>
                          <div className="font-bold text-xs text-white">Sophia Chen</div>
                          <div className="text-[10px] text-violet-400 font-mono">Screen Sharing</div>
                        </div>
                      </div>

                      <div className="p-5 rounded-2xl bg-[#1A1133] border border-violet-900/30 flex flex-col items-center text-center space-y-3">
                        <div className="w-16 h-16 rounded-full bg-[#241A42] flex items-center justify-center text-violet-300 font-bold text-lg">
                          YOU
                        </div>
                        <div>
                          <div className="font-bold text-xs text-white">You (Host)</div>
                          <div className="text-[10px] text-emerald-400 font-mono">Microphone Active</div>
                        </div>
                      </div>
                    </div>

                    {/* Call Control Strip */}
                    <div className="flex items-center justify-center space-x-3 pt-3">
                      <button className="p-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-900/40 transition cursor-pointer">
                        <PhoneCall className="w-4 h-4 rotate-135" />
                      </button>
                      <button className="p-3 rounded-xl bg-[#231A3E] hover:bg-violet-900/40 text-violet-200 border border-violet-900/40 transition cursor-pointer">
                        <Mic className="w-4 h-4" />
                      </button>
                      <button className="p-3 rounded-xl bg-[#231A3E] hover:bg-violet-900/40 text-violet-200 border border-violet-900/40 transition cursor-pointer">
                        <Video className="w-4 h-4" />
                      </button>
                      <button className="p-3 rounded-xl bg-[#231A3E] hover:bg-violet-900/40 text-violet-200 border border-violet-900/40 transition cursor-pointer">
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 3: SECURITY & PROTOCOL VIEW */}
                {activeShowcaseTab === 'security' && (
                  <div className="p-6 sm:p-8 min-h-[390px] flex flex-col justify-between bg-[#130B25] font-mono text-xs animate-fadeIn">
                    <div className="space-y-4">
                      <div className="flex items-center space-x-2 text-emerald-400 pb-2 border-b border-violet-900/30">
                        <Terminal className="w-4 h-4" />
                        <span className="font-bold tracking-wider">VERIFIED CRYPTOGRAPHIC PROTOCOL AUDIT</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-violet-300/80">
                        <div className="p-4 rounded-xl bg-[#18102E] border border-violet-800/40 space-y-1.5">
                          <div className="text-[10px] text-violet-400 uppercase font-bold">Cipher Standard</div>
                          <div className="text-white font-bold text-sm">AES-256-GCM (NIST Approved)</div>
                          <p className="text-[11px] text-violet-300/60 font-sans">
                            Authenticated encryption ensuring integrity, confidentiality, and anti-replay protection.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-[#18102E] border border-violet-800/40 space-y-1.5">
                          <div className="text-[10px] text-violet-400 uppercase font-bold">Key Derivation</div>
                          <div className="text-white font-bold text-sm">PBKDF2 / Web Crypto API</div>
                          <p className="text-[11px] text-violet-300/60 font-sans">
                            High iteration client-side salt and key derivation with hardware acceleration.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-[#18102E] border border-violet-800/40 space-y-1.5">
                          <div className="text-[10px] text-violet-400 uppercase font-bold">Transport Layer</div>
                          <div className="text-white font-bold text-sm">TLS 1.3 + WSS Socket.IO</div>
                          <p className="text-[11px] text-violet-300/60 font-sans">
                            Double encapsulation prevents packet sniffing or ISP traffic interception.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-[#18102E] border border-violet-800/40 space-y-1.5">
                          <div className="text-[10px] text-violet-400 uppercase font-bold">Zero-Knowledge State</div>
                          <div className="text-emerald-400 font-bold text-sm">100% Cryptographic Sovereignty</div>
                          <p className="text-[11px] text-violet-300/60 font-sans">
                            Database stores strictly ciphertext; private keys never leave user browsers.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-[#1B1233] rounded-xl border border-violet-800/40 flex items-center justify-between text-[11px] text-violet-300">
                      <div className="flex items-center space-x-2">
                        <Lock className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Ready for Enterprise & Private Sovereign Deployments</span>
                      </div>
                      <span className="text-emerald-400 font-bold">STATUS: COMPLIANT</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ================= 2. QUANTIX SIGNATURE BENTO GRID (CORE CAPABILITIES) ================= */}
        {features && features.length > 0 && (
          <section id="capabilities" data-gsap-section className="w-full max-w-6xl mx-auto px-6 py-16 md:py-24 flex flex-col items-center">
            <div className="text-center max-w-2xl mx-auto mb-16 flex flex-col items-center">
              <span className="px-3.5 py-1 rounded-full bg-violet-600/20 border border-violet-500/30 text-[10px] font-mono font-bold uppercase tracking-widest text-violet-300 mx-auto">
                {featuresBadge}
              </span>
              <h2
                style={textGlowStyle}
                className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight mt-4 text-center"
              >
                {featuresTitle}
              </h2>
              <p className="text-xs sm:text-sm text-violet-300/70 mt-3 leading-relaxed text-center">
                {featuresSubtitle}
              </p>
            </div>

            {/* Asymmetrical Perfectly Balanced Bento Grid */}
            <div className={`grid grid-cols-1 ${features.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'} gap-6 w-full mx-auto text-left`}>
              {features.map((feat, idx) => {
                // Determine responsive column span:
                // - Respect explicit CMS override feat.colSpan if set ('wide' | 'normal' | 'full')
                // - Otherwise auto-balance so NO row ever has empty holes:
                //   * 4 items: Row 1 is 2+1, Row 2 is 1+2 (staggered diagonal bento) -> 100% full!
                //   * 5 items: Row 1 is 2+1, Row 2 is 1+1+1 -> 100% full!
                //   * 6 items: Row 1 is 2+1, Row 2 is 1+1+1 (or 1+2) -> 100% full!
                let spanClass = 'col-span-1 md:col-span-1 lg:col-span-1';
                let isHighlight = false;

                if (feat.colSpan === 'full') {
                  spanClass = 'col-span-1 md:col-span-2 lg:col-span-3';
                  isHighlight = true;
                } else if (feat.colSpan === 'wide') {
                  spanClass = 'col-span-1 md:col-span-2 lg:col-span-2';
                  isHighlight = true;
                } else if (feat.colSpan === 'normal') {
                  spanClass = 'col-span-1 md:col-span-1 lg:col-span-1';
                  isHighlight = false;
                } else {
                  const total = features.length;
                  if (feat.layout === 'split') {
                    spanClass = 'col-span-1 md:col-span-2 lg:col-span-2';
                    isHighlight = true;
                  } else if (total === 4) {
                    // Staggered balanced diagonal bento: Card 0 and Card 3 are wide
                    if (idx === 0 || idx === 3) {
                      spanClass = 'col-span-1 md:col-span-2 lg:col-span-2';
                      isHighlight = true;
                    }
                  } else if (total === 5) {
                    if (idx === 0) {
                      spanClass = 'col-span-1 md:col-span-2 lg:col-span-2';
                      isHighlight = true;
                    }
                  } else if (total >= 6) {
                    if (idx === 0 || idx === 5) {
                      spanClass = 'col-span-1 md:col-span-2 lg:col-span-2';
                      isHighlight = true;
                    }
                  } else if (total === 1) {
                    spanClass = 'col-span-1 md:col-span-2 lg:col-span-3';
                    isHighlight = true;
                  }
                }

                const layout = feat.layout || 'banner-top';
                const imageSize = feat.imageSize || 'banner'; // 'banner' | 'medium' | 'compact' | 'icon'
                const imageFit = feat.imageFit || 'cover'; // 'cover' | 'contain'
                const hasImage = Boolean(feat.image);

                const ACCENT_THEMES = {
                  violet: {
                    border: 'border-violet-800/40 hover:border-violet-500/70',
                    glow: 'hover:shadow-violet-900/30',
                    topGlow: 'group-hover:via-violet-400/80',
                    iconBg: 'from-violet-600/30 to-fuchsia-600/20 border-violet-500/40 text-violet-300',
                    badge: 'bg-[#120921] text-violet-300 border-violet-800/40',
                    check: 'text-violet-400',
                    cardBg: 'bg-[#160E2C]/85',
                    highlightBg: 'bg-gradient-to-br from-[#1C1236]/90 via-[#160E2C]/90 to-[#120B24]/90'
                  },
                  cyan: {
                    border: 'border-cyan-800/40 hover:border-cyan-500/70',
                    glow: 'hover:shadow-cyan-900/30',
                    topGlow: 'group-hover:via-cyan-400/80',
                    iconBg: 'from-cyan-600/30 to-blue-600/20 border-cyan-500/40 text-cyan-300',
                    badge: 'bg-[#06121E] text-cyan-300 border-cyan-800/40',
                    check: 'text-cyan-400',
                    cardBg: 'bg-[#0A1624]/85',
                    highlightBg: 'bg-gradient-to-br from-[#0F1E33]/90 via-[#0B1728]/90 to-[#070F1B]/90'
                  },
                  emerald: {
                    border: 'border-emerald-800/40 hover:border-emerald-500/70',
                    glow: 'hover:shadow-emerald-900/30',
                    topGlow: 'group-hover:via-emerald-400/80',
                    iconBg: 'from-emerald-600/30 to-teal-600/20 border-emerald-500/40 text-emerald-300',
                    badge: 'bg-[#05140D] text-emerald-300 border-emerald-800/40',
                    check: 'text-emerald-400',
                    cardBg: 'bg-[#071810]/85',
                    highlightBg: 'bg-gradient-to-br from-[#0C2418]/90 via-[#091C13]/90 to-[#06140D]/90'
                  },
                  amber: {
                    border: 'border-amber-800/40 hover:border-amber-500/70',
                    glow: 'hover:shadow-amber-900/30',
                    topGlow: 'group-hover:via-amber-400/80',
                    iconBg: 'from-amber-600/30 to-orange-600/20 border-amber-500/40 text-amber-300',
                    badge: 'bg-[#180E03] text-amber-300 border-amber-800/40',
                    check: 'text-amber-400',
                    cardBg: 'bg-[#181006]/85',
                    highlightBg: 'bg-gradient-to-br from-[#261808]/90 via-[#1D1206]/90 to-[#140C04]/90'
                  },
                  rose: {
                    border: 'border-rose-800/40 hover:border-rose-500/70',
                    glow: 'hover:shadow-rose-900/30',
                    topGlow: 'group-hover:via-rose-400/80',
                    iconBg: 'from-rose-600/30 to-pink-600/20 border-rose-500/40 text-rose-300',
                    badge: 'bg-[#1A0812] text-rose-300 border-rose-800/40',
                    check: 'text-rose-400',
                    cardBg: 'bg-[#180812]/85',
                    highlightBg: 'bg-gradient-to-br from-[#270E1B]/90 via-[#1E0B15]/90 to-[#14070E]/90'
                  }
                };

                const th = ACCENT_THEMES[feat.accentColor] || ACCENT_THEMES.violet;
                const fitClass = imageFit === 'contain' ? 'object-contain p-2' : 'object-cover';

                let imgHeightClass = 'h-44 sm:h-52';
                if (imageSize === 'medium') {
                  imgHeightClass = 'h-36 sm:h-44';
                } else if (imageSize === 'compact') {
                  imgHeightClass = 'h-24 sm:h-30';
                } else if (isHighlight && imageSize === 'banner') {
                  imgHeightClass = 'h-52 sm:h-64';
                }

                const isSplitLayout = layout === 'split' && hasImage && imageSize !== 'icon';
                const isOverlayLayout = layout === 'card-overlay' && hasImage;
                const isBottomLayout = layout === 'banner-bottom' && hasImage && imageSize !== 'icon';
                const cardGlow = isBoxGlow ? getBoxGlowClass(isBoxGlow, boxGlowIntensity, th.glow, boxGlowColor) : 'shadow-md';

                return (
                  <SpotlightCard
                    key={idx}
                    data-gsap-card
                    spotlightColor="rgba(167, 139, 250, 0.16)"
                    className={`relative p-7 sm:p-8 rounded-3xl ${th.cardBg} border ${th.border} transition-all duration-300 flex flex-col justify-between group overflow-hidden ${cardGlow} ${hoverScaleEnabled ? 'hover:-translate-y-1 hover:scale-[1.015]' : ''} backdrop-blur-xl min-w-0 ${spanClass} ${
                      isHighlight ? th.highlightBg : ''
                    }`}
                  >
                    {/* Glowing Top Bevel Edge */}
                    {isBoxGlow && (
                      <div className={`absolute top-0 inset-x-8 h-px bg-gradient-to-r from-transparent via-violet-500/0 ${th.topGlow} to-transparent transition-all duration-300 z-20`} />
                    )}

                    {/* OVERLAY LAYOUT: Full-Bleed Artwork Backdrop */}
                    {isOverlayLayout && (
                      <div className="absolute inset-0 overflow-hidden pointer-events-none">
                        <img
                          src={feat.image}
                          alt={feat.title}
                          className={`w-full h-full ${fitClass} filter brightness-[0.38] group-hover:scale-105 transition-transform duration-700`}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#07050E] via-[#07050E]/60 to-transparent" />
                      </div>
                    )}

                    {/* SPLIT LAYOUT: Side-by-Side (for wide cards) */}
                    {isSplitLayout ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center h-full relative z-10">
                        <div className="flex flex-col justify-between h-full">
                          <div>
                            <div className="flex items-center justify-between mb-5">
                              {hasImage && (layout === 'icon' || imageSize === 'icon') ? (
                                <img
                                  src={feat.image}
                                  alt={feat.title}
                                  className="w-12 h-12 object-contain rounded-2xl border border-violet-500/40 bg-[#120A22] p-1.5 shadow-md"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-violet-600/30 to-fuchsia-600/20 border border-violet-500/40 text-violet-300 flex items-center justify-center group-hover:scale-105 transition-transform shadow-inner">
                                  {renderIcon(feat.icon, 'w-6 h-6')}
                                </div>
                              )}
                              {feat.badge && (
                                <span className={`px-3 py-1 text-[10px] font-mono font-bold ${th.badge} border rounded-lg tracking-wide uppercase`}>
                                  {feat.badge}
                                </span>
                              )}
                            </div>
                            <h3
                              style={textGlowStyle}
                              className="font-bold text-white mb-2.5 tracking-tight text-xl sm:text-2xl"
                            >
                              {feat.title}
                            </h3>
                            <p className="text-xs sm:text-sm text-violet-300/70 leading-relaxed">
                              {feat.description}
                            </p>
                          </div>

                          <div className="mt-6 pt-4 border-t border-violet-900/30 flex flex-wrap items-center gap-4 text-xs font-mono text-violet-300/80">
                            <div className="flex items-center space-x-1.5">
                              <Check className={`w-4 h-4 ${th.check}`} />
                              <span>AES-256-GCM</span>
                            </div>
                            <div className="flex items-center space-x-1.5">
                              <Check className={`w-4 h-4 ${th.check}`} />
                              <span>PBKDF2 Keys</span>
                            </div>
                          </div>
                        </div>

                        <div className="w-full h-full min-h-[200px] sm:min-h-[260px] rounded-2xl overflow-hidden border border-violet-800/40 bg-[#120A22] relative group-hover:border-violet-500/60 transition-all shadow-xl">
                          <img
                            src={feat.image}
                            alt={feat.title}
                            className={`w-full h-full ${fitClass} group-hover:scale-105 transition-transform duration-500`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#160E2C]/50 via-transparent to-transparent pointer-events-none" />
                        </div>
                      </div>
                    ) : isOverlayLayout ? (
                      /* OVERLAY LAYOUT CONTENT */
                      <div className="flex flex-col justify-between h-full relative z-10">
                        <div className="flex items-center justify-between mb-5">
                          {hasImage && (layout === 'icon' || imageSize === 'icon') ? (
                            <img
                              src={feat.image}
                              alt={feat.title}
                              className="w-12 h-12 object-contain rounded-2xl border border-violet-700/60 bg-[#120A22] p-1.5 shadow-md"
                            />
                          ) : (
                            <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${th.iconBg} border flex items-center justify-center group-hover:scale-105 transition-transform shadow-inner`}>
                              {renderIcon(feat.icon, 'w-6 h-6')}
                            </div>
                          )}
                          {feat.badge && (
                            <span className={`px-3 py-1 text-[10px] font-mono font-bold ${th.badge} border rounded-lg tracking-wide uppercase`}>
                              {feat.badge}
                            </span>
                          )}
                        </div>

                        <div className="p-5 rounded-2xl bg-[#0B0716]/80 border border-violet-700/30 backdrop-blur-md mt-6 shadow-2xl">
                          <h3
                            style={textGlowStyle}
                            className={`font-bold text-white mb-2 tracking-tight ${isHighlight ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'}`}
                          >
                            {feat.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-violet-200/80 leading-relaxed">
                            {feat.description}
                          </p>
                        </div>
                      </div>
                    ) : isBottomLayout ? (
                      /* BOTTOM VISUAL LAYOUT */
                      <div className="flex flex-col justify-between h-full relative z-10">
                        <div>
                          <div className="flex items-center justify-between mb-5">
                            <div className="flex items-center space-x-3">
                              {hasImage && (layout === 'icon' || imageSize === 'icon') ? (
                                <img
                                  src={feat.image}
                                  alt={feat.title}
                                  className="w-12 h-12 object-contain rounded-2xl border border-violet-700/60 bg-[#120A22] p-1.5 shadow-md"
                                />
                              ) : (
                                <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${th.iconBg} border flex items-center justify-center group-hover:scale-105 transition-transform shadow-inner`}>
                                  {renderIcon(feat.icon, 'w-6 h-6')}
                                </div>
                              )}
                            </div>
                            {feat.badge && (
                              <span className={`px-3 py-1 text-[10px] font-mono font-bold ${th.badge} border rounded-lg tracking-wide uppercase`}>
                                {feat.badge}
                              </span>
                            )}
                          </div>

                          <h3 className={`font-bold text-white mb-2.5 tracking-tight ${isHighlight ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'}`}>
                            {feat.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-violet-300/70 leading-relaxed max-w-2xl">
                            {feat.description}
                          </p>
                        </div>

                        <div className={`w-full rounded-2xl overflow-hidden mt-6 border border-violet-800/40 bg-[#120A22] relative group-hover:border-violet-500/60 transition-all shadow-xl group-hover:shadow-violet-900/40 ${imgHeightClass}`}>
                          <img
                            src={feat.image}
                            alt={feat.title}
                            className={`w-full h-full ${fitClass} group-hover:scale-105 transition-transform duration-500`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#160E2C]/70 via-transparent to-transparent pointer-events-none" />
                        </div>

                        {isHighlight && (
                          <div className="mt-5 pt-4 border-t border-violet-900/30 flex flex-wrap items-center gap-4 text-xs font-mono text-violet-300/80">
                            <div className="flex items-center space-x-1.5">
                              <Check className={`w-4 h-4 ${th.check}`} />
                              <span>AES-256-GCM</span>
                            </div>
                            <div className="flex items-center space-x-1.5">
                              <Check className={`w-4 h-4 ${th.check}`} />
                              <span>PBKDF2 Salted Keys</span>
                            </div>
                            <div className="flex items-center space-x-1.5">
                              <Check className={`w-4 h-4 ${th.check}`} />
                              <span>Zero Server Plaintext</span>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* TOP BANNER / ICON LAYOUT (Default & Top Banner) */
                      <div className="flex flex-col justify-between h-full relative z-10">
                        <div>
                          {/* Card Header: Icon & Badge */}
                          <div className="flex items-center justify-between mb-5">
                            <div className="flex items-center space-x-3">
                              {hasImage && (layout === 'icon' || imageSize === 'icon') ? (
                                <img
                                  src={feat.image}
                                  alt={feat.title}
                                  className="w-14 h-14 object-contain rounded-2xl border border-violet-800/40 bg-[#120A22] p-1.5 shadow-md"
                                />
                              ) : (
                                <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${th.iconBg} border flex items-center justify-center group-hover:scale-105 transition-transform shadow-inner`}>
                                  {renderIcon(feat.icon, 'w-6 h-6')}
                                </div>
                              )}
                            </div>

                            {feat.badge && (
                              <span className={`px-3 py-1 text-[10px] font-mono font-bold ${th.badge} border rounded-lg tracking-wide uppercase`}>
                                {feat.badge}
                              </span>
                            )}
                          </div>

                          {/* Prominent Feature Graphic / Banner */}
                          {hasImage && layout !== 'icon' && imageSize !== 'icon' && (
                            <div
                              className={`w-full rounded-2xl overflow-hidden mb-5 border border-violet-800/40 bg-[#120A22] relative group-hover:border-violet-500/60 transition-all shadow-xl group-hover:shadow-violet-900/40 ${imgHeightClass}`}
                            >
                              <img
                                src={feat.image}
                                alt={feat.title}
                                className={`w-full h-full ${fitClass} group-hover:scale-105 transition-transform duration-500`}
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#160E2C]/70 via-transparent to-transparent pointer-events-none" />
                            </div>
                          )}

                          <h3
                            className={`font-bold text-white mb-2.5 tracking-tight ${
                              isHighlight ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
                            }`}
                          >
                            {feat.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-violet-300/70 leading-relaxed max-w-2xl">
                            {feat.description}
                          </p>
                        </div>

                        {isHighlight && (
                          <div className="mt-6 pt-5 border-t border-violet-900/30 flex flex-wrap items-center gap-4 text-xs font-mono text-violet-300/80">
                            <div className="flex items-center space-x-1.5">
                              <Check className={`w-4 h-4 ${th.check}`} />
                              <span>AES-256-GCM</span>
                            </div>
                            <div className="flex items-center space-x-1.5">
                              <Check className={`w-4 h-4 ${th.check}`} />
                              <span>PBKDF2 Salted Keys</span>
                            </div>
                            <div className="flex items-center space-x-1.5">
                              <Check className={`w-4 h-4 ${th.check}`} />
                              <span>Zero Server Plaintext</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </SpotlightCard>
                );
              })}
            </div>
          </section>
        )}

        {/* ================= 4. QUANTIX PERFORMANCE METRICS ================= */}
        {stats && stats.length > 0 && (() => {
          const wrapperColorKey = config.statsWrapperColor || 'aurora';
          const isGlowEnabled = isBoxGlow && config.statsWrapperGlow !== false;
          const isCentered = config.statsAlignment !== 'left';
          const wrapTh = (STATS_WRAPPER_THEMES && STATS_WRAPPER_THEMES[wrapperColorKey]) || STATS_WRAPPER_THEMES?.aurora || {
            border: 'border-violet-500/40',
            containerBg: 'bg-gradient-to-b from-[#18102E]/90 to-[#100820]/95',
            boxGlow: 'shadow-[0_0_40px_rgba(168,85,247,0.3)]',
            topLaser: 'from-violet-500 via-fuchsia-400 to-cyan-400',
            ambientGlow: 'from-violet-600/25 via-fuchsia-600/15 to-cyan-600/25'
          };
          const wrapperBoxGlow = isGlowEnabled
            ? getBoxGlowClass(true, boxGlowIntensity, wrapTh.boxGlow, boxGlowColor)
            : 'shadow-lg';

          return (
            <section id="metrics" data-gsap-section className="w-full max-w-6xl mx-auto px-6 py-14 flex justify-center relative">
              {/* Ambient Background Aura Glow controlled by Admin */}
              {isGlowEnabled && (
                <div
                  className={`absolute inset-0 max-w-5xl mx-auto bg-gradient-to-r ${wrapTh.ambientGlow} rounded-3xl blur-3xl pointer-events-none -z-10`}
                />
              )}

              <div
                className={`w-full rounded-3xl ${wrapTh.containerBg} border ${wrapTh.border} ${wrapperBoxGlow} p-6 sm:p-10 md:p-12 shadow-2xl backdrop-blur-2xl relative overflow-hidden transition-all duration-500`}
              >
                {animEnabled && isGlowEnabled && (
                  <BorderBeam size={260} duration={11} colorFrom="#818cf8" colorTo="#22d3ee" />
                )}
                {/* Top Glowing Laser Edge controlled by Admin */}
                {isGlowEnabled && (
                  <div className={`absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r ${wrapTh.topLaser}`} />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 w-full">
                  {stats.map((st, idx) => {
                    const fallbackColor = idx === 0 ? 'violet' : idx === 1 ? 'emerald' : 'cyan';
                    const th = (STAT_THEMES && STAT_THEMES[st.accentColor]) || (STAT_THEMES && STAT_THEMES[fallbackColor]) || {
                      border: 'border-violet-500/50',
                      cardBg: 'bg-gradient-to-b from-[#1E1138]/90 to-[#140A26]/90',
                      glowBox: 'shadow-[0_0_25px_rgba(168,85,247,0.3)]',
                      topLaser: 'from-transparent via-violet-400 to-transparent',
                      gradientText: 'from-violet-300 via-fuchsia-300 to-indigo-200'
                    };
                    const statCardGlow = isBoxGlow
                      ? getBoxGlowClass(true, boxGlowIntensity, th.glowBox, boxGlowColor)
                      : 'shadow-sm';

                    return (
                      <div
                        key={idx}
                        className={`relative p-6 sm:p-8 rounded-2xl border ${th.border} ${th.cardBg} ${statCardGlow} flex flex-col ${
                          isCentered ? 'items-center text-center justify-center' : 'items-start text-left justify-start'
                        } transition-all duration-300 group overflow-hidden w-full`}
                      >
                        {/* Top Glowing Laser Edge */}
                        {isBoxGlow && (
                          <div className={`absolute top-0 inset-x-4 h-[2px] bg-gradient-to-r ${th.topLaser} transition-opacity duration-300`} />
                        )}

                        {/* Ambient Accent Radial Glow */}
                        {isBoxGlow && (
                          <div className="absolute -top-12 -right-12 w-28 h-28 rounded-full blur-2xl pointer-events-none opacity-30 group-hover:opacity-70 transition duration-500" />
                        )}

                        <span
                          style={textGlowStyle}
                          className={`text-4xl md:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r ${th.gradientText} tracking-tight font-mono ${isCentered ? 'text-center' : ''}`}
                        >
                          <NumberTicker value={st.value} />
                        </span>
                        <span className={`text-xs font-bold text-white mt-3 uppercase tracking-wider font-mono ${isCentered ? 'text-center' : ''}`}>
                          {st.label}
                        </span>
                        {(st.description || st.desc) && (
                          <p className={`text-xs sm:text-sm text-violet-200/90 mt-1.5 leading-relaxed font-sans ${isCentered ? 'text-center' : ''}`}>
                            {st.description || st.desc}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })()}

        {/* ================= 5. QUANTIX APP INTERFACE SHOWCASE ================= */}
        {previewSection?.enabled && (() => {
          const showcaseGlow = isBoxGlow
            ? getBoxGlowClass(isBoxGlow, boxGlowIntensity, 'shadow-[0_0_60px_rgba(168,85,247,0.35)]', boxGlowColor)
            : 'shadow-2xl';
          const innerFrameGlow = isBoxGlow
            ? getBoxGlowClass(isBoxGlow, boxGlowIntensity, 'shadow-[0_0_40px_rgba(168,85,247,0.3)]', boxGlowColor)
            : 'shadow-2xl';

          return (
            <section id="showcase" data-gsap-section className="w-full max-w-6xl mx-auto px-6 py-16 md:py-24 flex justify-center relative">
              {/* Ambient Glow Halo */}
              {isBoxGlow && (
                <div className="absolute inset-0 max-w-5xl mx-auto bg-gradient-to-r from-violet-600/25 via-fuchsia-600/15 to-cyan-600/25 rounded-[3rem] blur-3xl pointer-events-none -z-10" />
              )}

              <div className={`w-full rounded-[2.5rem] bg-gradient-to-b from-[#1C1236] to-[#120B24] border border-violet-800/40 p-8 sm:p-14 lg:p-16 relative overflow-hidden ${showcaseGlow} text-center mx-auto transition-all duration-500`}>
                {animEnabled && isBoxGlow && (
                  <BorderBeam size={280} duration={12} colorFrom="#c084fc" colorTo="#22d3ee" />
                )}
                {isBoxGlow && (
                  <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-400" />
                )}

                <div className="max-w-2xl mx-auto space-y-4 flex flex-col items-center">
                  <span className="inline-flex items-center justify-center px-4 py-1 bg-violet-600/20 text-violet-300 border border-violet-500/30 text-[10px] font-bold rounded-full uppercase tracking-widest mx-auto font-mono">
                    Full-Featured Interface
                  </span>
                  <h2
                    style={textGlowStyle}
                    className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight text-center"
                  >
                    {previewSection.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-violet-300/70 leading-relaxed text-center">
                    {previewSection.description}
                  </p>
                </div>

                {previewSection.imageUrl && (
                  <div className={`mt-12 max-w-5xl mx-auto rounded-2xl overflow-hidden border border-violet-800/40 bg-[#16102C] ${innerFrameGlow} transition-all duration-500`}>
                    {/* Encrypted Session Top Bar */}
                    <div className="px-4 py-3 bg-[#1A1233] border-b border-violet-900/40 flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: '#FF5F56', boxShadow: '0 0 8px rgba(255, 95, 86, 0.8)' }} />
                        <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: '#FFBD2E', boxShadow: '0 0 8px rgba(255, 189, 46, 0.8)' }} />
                        <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: '#27C93F', boxShadow: '0 0 8px rgba(39, 201, 63, 0.8)' }} />
                      </div>
                      <div className="flex items-center space-x-1.5 text-[10px] font-mono text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-3 py-0.5 rounded-full">
                        <Lock className="w-2.5 h-2.5" />
                        <span>{brandTagline || 'END-TO-END ENCRYPTED'}</span>
                      </div>
                      <div className="w-10" />
                    </div>

                    <img
                      src={previewSection.imageUrl}
                      alt="App Showcase"
                      className="w-full h-auto max-h-[520px] object-cover mx-auto"
                    />
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* ================= 6. QUANTIX ARCHITECTURAL FAQ ACCORDION ================= */}
        {(() => {
          const activeFaqs = Array.isArray(faqs) && faqs.length > 0
            ? faqs.filter((f) => f.enabled !== false)
            : QUANTIX_FAQS.map((f) => ({ question: f.q, answer: f.a }));

          if (!activeFaqs || activeFaqs.length === 0) return null;

          const faqContainerGlow = isBoxGlow
            ? getBoxGlowClass(isBoxGlow, boxGlowIntensity, 'shadow-[0_0_60px_rgba(168,85,247,0.35)]', boxGlowColor)
            : 'shadow-2xl';

          return (
            <section id="faq" data-gsap-section className="w-full max-w-6xl mx-auto px-6 py-16 md:py-24 flex justify-center relative">
              {/* Ambient Glow Halo */}
              {isBoxGlow && (
                <div className="absolute inset-0 max-w-5xl mx-auto bg-gradient-to-r from-violet-600/25 via-fuchsia-600/15 to-cyan-600/25 rounded-[3rem] blur-3xl pointer-events-none -z-10" />
              )}

              <div className={`w-full rounded-[2.5rem] bg-gradient-to-b from-[#1C1236] to-[#120B24] border border-violet-800/40 p-8 sm:p-12 lg:p-14 relative overflow-hidden ${faqContainerGlow} transition-all duration-500`}>
                {isBoxGlow && (
                  <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-400" />
                )}

                <div className="text-center max-w-2xl mx-auto mb-10 flex flex-col items-center">
                  <span className="px-3.5 py-1 rounded-full bg-violet-600/20 border border-violet-500/30 text-[10px] font-mono font-bold uppercase tracking-widest text-violet-300 mx-auto">
                    {faqBadge}
                  </span>
                  <h2
                    style={textGlowStyle}
                    className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight mt-4 text-center"
                  >
                    {faqTitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-violet-300/70 mt-2.5 text-center">
                    {faqSubtitle}
                  </p>
                </div>

                <div className="w-full space-y-3.5 max-w-4xl mx-auto">
                  {activeFaqs.map((faq, idx) => {
                    const isOpen = openFaqIndex === idx;
                    const faqBoxGlow = isBoxGlow
                      ? (isOpen
                          ? getBoxGlowClass(isBoxGlow, boxGlowIntensity, 'shadow-[0_0_30px_rgba(168,85,247,0.4)]', boxGlowColor)
                          : getBoxGlowClass(isBoxGlow, boxGlowIntensity, 'shadow-[0_0_20px_rgba(168,85,247,0.22)]', boxGlowColor))
                      : 'shadow-sm';
                    const faqBorder = isOpen
                      ? 'border-violet-400/90 bg-[#221642]/95 ring-1 ring-violet-400/50'
                      : 'border-violet-700/50 bg-[#160E2C]/90 hover:border-violet-400/70 hover:bg-[#1E1338]';

                    return (
                      <div
                        key={idx}
                        className={`relative rounded-2xl ${faqBorder} ${faqBoxGlow} overflow-hidden transition-all duration-300 group`}
                      >
                        {/* Top glowing laser line on active or hover */}
                        {isBoxGlow && (
                          <div
                            className={`absolute top-0 inset-x-4 h-[2px] bg-gradient-to-r from-transparent via-violet-400 to-transparent transition-opacity duration-300 ${
                              isOpen ? 'opacity-100 shadow-[0_0_8px_#A855F7]' : 'opacity-40 group-hover:opacity-90'
                            }`}
                          />
                        )}

                        <button
                          type="button"
                          onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                          className="w-full px-6 py-4.5 flex items-center justify-between text-left cursor-pointer hover:bg-violet-900/20 transition relative z-10"
                        >
                          <span
                            style={isTextGlow ? textGlowStyle : {}}
                            className={`font-bold text-sm sm:text-base text-white pr-4 transition-all duration-200 ${
                              isOpen ? 'text-violet-100' : 'group-hover:text-violet-200'
                            }`}
                          >
                            {faq.question}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-violet-400 transition-transform duration-200 shrink-0 ${
                              isOpen ? 'rotate-180 text-fuchsia-400 drop-shadow-[0_0_6px_#E879F9]' : 'group-hover:text-violet-300'
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="px-6 pb-5 pt-1 text-xs sm:text-sm text-violet-200/90 leading-relaxed border-t border-violet-900/40 animate-fadeIn">
                            {faq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })()}

        {/* ================= 7. QUANTIX FINAL CONVERSION IMAGE BANNER ================= */}
        {ctaBanner?.enabled !== false && (
          <section data-gsap-section className="w-full max-w-6xl mx-auto px-6 py-14 md:py-20 flex justify-center">
            <div className={`w-full rounded-[2.5rem] overflow-hidden border border-violet-800/40 relative ${
              isBoxGlow ? getBoxGlowClass(isBoxGlow, boxGlowIntensity, 'shadow-[0_0_50px_rgba(168,85,247,0.35)]', boxGlowColor) : 'shadow-xl'
            } bg-[#120B24] group min-h-[360px] sm:min-h-[420px] flex items-center justify-center`}>
              {/* Background Image (replacing plain gradient) */}
              <img
                src={ctaBanner?.imageUrl || hero?.heroImage || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1600&q=80'}
                alt="Call to action background"
                className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 filter brightness-[0.55]"
              />

              {/* Ambient Scrim for crystal clear readability */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/65 pointer-events-none" />
              <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-violet-400/60 to-transparent" />

              {/* Content with Text Borders and Action Buttons on the Image */}
              <div className="relative z-10 flex flex-col items-center justify-center p-8 sm:p-14 text-center max-w-3xl mx-auto">
                <span className="inline-flex items-center space-x-1.5 px-3.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-[10px] font-mono font-bold text-violet-200 uppercase tracking-widest mb-4 shadow-lg">
                  <Sparkles className="w-3 h-3 text-fuchsia-400" />
                  <span>{ctaBanner?.badgeText || 'Get Started in Under 30 Seconds'}</span>
                </span>

                <h2
                  style={textGlowStyle}
                  className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.8)]"
                >
                  {ctaBanner?.title || 'Ready to Experience Truly Sovereign Communication?'}
                </h2>

                <p className="mt-4 text-xs sm:text-base text-violet-100 max-w-xl leading-relaxed drop-shadow-md">
                  {ctaBanner?.subtitle || 'Create your account with instant client-side key generation. No phone number required, zero tracking cookies, pure cryptographic privacy.'}
                </p>

                {/* Buttons with clean borders on the image */}
                <div className="mt-8 flex flex-col sm:flex-row items-center gap-4">
                  <Link
                    to={ctaBanner?.primaryButtonLink || hero?.primaryCtaLink || '/register'}
                    className="px-8 py-3.5 rounded-2xl bg-violet-600/90 hover:bg-violet-600 border border-violet-400/50 hover:border-violet-300 text-white font-bold text-sm shadow-xl shadow-black/60 flex items-center space-x-2 transition hover:scale-105 active:scale-95 cursor-pointer backdrop-blur-md"
                  >
                    <span>{ctaBanner?.primaryButtonText || hero?.primaryCtaText || 'Create Free Account'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to={ctaBanner?.secondaryButtonLink || hero?.secondaryCtaLink || '/login'}
                    className="px-8 py-3.5 rounded-2xl bg-black/50 hover:bg-black/70 border border-white/25 hover:border-white/50 text-white font-semibold text-sm transition cursor-pointer backdrop-blur-md"
                  >
                    <span>{ctaBanner?.secondaryButtonText || hero?.secondaryCtaText || 'Launch Messenger'}</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* ================= QUANTIX RICH FOOTER ================= */}
      <footer className="border-t border-violet-900/40 bg-[#0C071A] relative z-10 w-full flex flex-col items-center">
        <div className="max-w-6xl w-full mx-auto px-6 pt-14 pb-10 flex flex-col space-y-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-8 border-b border-violet-900/30">
            {/* Brand identity column */}
            <div className="space-y-3 max-w-sm">
              <div className="flex items-center space-x-3">
                {brandLogo ? (
                  <img src={brandLogo} alt={brandName} className="h-7 object-contain rounded-md" />
                ) : (
                  <PulseLogo size={28} iconOnly={true} />
                )}
                {brandName === 'PulseChat' ? (
                  <span className="font-extrabold text-lg tracking-tight">
                    <span className="text-indigo-400">Pulse</span>
                    <span className="text-white">Chat</span>
                  </span>
                ) : (
                  <span className="font-extrabold text-lg text-white tracking-tight">{brandName}</span>
                )}
              </div>
              <p className="text-xs text-violet-300/60 leading-relaxed">
                Next-generation encrypted messenger with zero-knowledge AES-256-GCM cryptography, DTLS-SRTP WebRTC peer calling, and verified data sovereignty.
              </p>
            </div>

            {/* Social channels row */}
            {activeSocialLinks.length > 0 && (
              <div className="flex flex-col sm:items-end space-y-2.5">
                <span className="text-[11px] font-mono uppercase tracking-wider text-violet-400/80 font-bold">
                  Official Channels & Community
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {activeSocialLinks.map((soc, idx) => (
                    <a
                      key={idx}
                      href={soc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-9 h-9 rounded-xl bg-[#1C1337] hover:bg-violet-900/50 border border-violet-800/40 text-violet-200 hover:text-white flex items-center justify-center p-2 transition hover:scale-105 shadow-xs cursor-pointer"
                      title={soc.label || soc.platform}
                    >
                      <SocialBrandIcon
                        platform={soc.platform}
                        url={soc.url}
                        iconUrl={soc.iconUrl}
                        autoFetch={soc.autoFetch}
                        className="w-4 h-4"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Bar: Copyright & Operational Status */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-violet-400/60">
            <div className="flex items-center space-x-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />
              <span className="text-emerald-400/90 font-mono text-[11px] font-bold">All Systems Operational</span>
              <span>•</span>
              <span>{footer?.copyrightText || 'PulseChat © 2026. All rights reserved.'}</span>
            </div>

            {footer?.links && footer.links.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-6 text-violet-300/80">
                {footer.links.map((lnk, idx) => (
                  <a
                    key={idx}
                    href={lnk.url || '#'}
                    className="hover:text-white transition duration-150"
                  >
                    {lnk.label}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ================= MASSIVE KINETIC "YOUR_BRAIN" FULL-WIDTH SCROLL BANNER ================= */}
        <div
          ref={footerSignatureRef}
          className="w-full pt-8 pb-4 px-0 overflow-hidden flex flex-col items-center justify-center relative select-none border-t border-violet-900/30"
        >
          {/* Ambient dynamic glow halo */}
          <div
            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-56 bg-gradient-to-t from-violet-600/40 via-fuchsia-600/25 to-transparent rounded-full blur-3xl pointer-events-none transition-opacity duration-700"
            style={{
              opacity: 0.25 + footerScrollFactor * 0.75,
              transform: `scale(${0.9 + footerScrollFactor * 0.2})`
            }}
          />

          {/* Kinetic Letter-spacing "Open and Close" on Scroll Typography */}
          <div
            className="w-full text-center flex items-center justify-center transition-all duration-300 ease-out py-2 overflow-visible"
            style={{
              letterSpacing: `${(0.02 + footerScrollFactor * 0.20).toFixed(3)}em`,
              transform: `scale(${0.90 + footerScrollFactor * 0.10}) translateZ(0)`,
              opacity: 0.40 + footerScrollFactor * 0.60
            }}
          >
            <span
              style={textGlowStyle}
              className="w-full block font-black text-[15vw] sm:text-[16vw] md:text-[17vw] lg:text-[18vw] leading-none tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-white via-violet-200/90 to-violet-950 font-mono uppercase drop-shadow-[0_0_40px_rgba(168,85,247,0.45)] hover:tracking-[0.26em] transition-all duration-500 cursor-default whitespace-nowrap"
            >
              {footer?.bigText || 'YOUR_BRAIN'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};

