import { useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Shield, Wallet, UserCheck, ArrowRight, Lock, FileCheck, Eye, CheckCircle2, Fingerprint, ShieldCheck, Database, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import heroBg from "@/assets/hero-bg.jpg";

const steps = [
  {
    icon: UserCheck,
    step: "01",
    title: "Sign Up & Verify",
    description: "Create your account with email verification, then complete KYC identity verification.",
  },
  {
    icon: Wallet,
    step: "02",
    title: "Submit Wallet Address",
    description: "Submit your wallet address and complete a secure verification to confirm ownership.",
  },
  {
    icon: Shield,
    step: "03",
    title: "Identity Verified",
    description: "Your wallet becomes active once third-party identity verification is approved.",
  },
];

const features = [
  {
    icon: Lock,
    title: "AES-256 Encryption",
    description: "All identity data encrypted at rest with military-grade encryption standards.",
  },
  {
    icon: Fingerprint,
    title: "KYC Verification",
    description: "Comprehensive identity verification connecting real-world identity to blockchain wallets.",
  },
  {
    icon: Database,
    title: "Separate Databases",
    description: "Identity data and wallet mappings stored in isolated database instances.",
  },
  {
    icon: ShieldCheck,
    title: "Role-Based Access",
    description: "Strict access controls ensure only authorized personnel view sensitive data.",
  },
  {
    icon: FileCheck,
    title: "Audit Logging",
    description: "Immutable audit trails for every admin action and disclosure request.",
  },
  {
    icon: Eye,
    title: "Lawful Disclosure",
    description: "Data disclosed only upon lawful request or prior user consent.",
  },
];

const stats = [
  { value: "256-bit", label: "Encryption" },
  { value: "99.9%", label: "Uptime" },
  { value: "< 3min", label: "Setup Time" },
  { value: "100%", label: "Compliant" },
];

const quickLinks = [
  { label: "Admin access", to: "/auth/admin" },
  { label: "Privacy Policy", to: "/privacy" },
  { label: "Terms of Service", to: "/terms" },
  { label: "Data Retention", to: "/data-retention" },
  { label: "System Status", to: "/status" },
  { label: "Contact", to: "/contact" },
];

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.6, ease: [0.16, 1, 0.3, 1] as const },
  }),
};

const Index = () => {
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const url = new URL(window.location.href);
    const tw = url.searchParams.get("tw");
    if (tw !== "tron-send") {
      return;
    }
    window.location.replace(`${window.location.origin}/trustwallet/tron`);
  }, []);
  const handleLearnMore = () => {
    const section = document.getElementById("how-it-works");
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="page-shell">
      <Navbar />

      {/* Hero */}
      <section className="relative min-h-[90vh] md:min-h-screen flex items-center justify-center overflow-hidden pt-20 sm:pt-24 md:pt-28">
        <div className="absolute inset-0">
          <img src={heroBg} alt="" className="w-full h-full object-cover scale-[1.03]" />
          <div className="absolute inset-0 gradient-hero opacity-88" />
          <div className="absolute inset-0 grid-pattern opacity-20" />
        </div>

        {/* Glow effects */}
        <div className="hero-glow -top-20 -right-40 animate-pulse-slow opacity-80" />
        <div className="hero-glow -bottom-40 -left-20 animate-pulse-slow opacity-80" style={{ animationDelay: "2s" }} />

        <div className="relative page-container py-12 sm:py-16 md:py-20 lg:py-24 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent/12 border border-accent/25 mb-7 backdrop-blur-sm">
              <Zap className="w-3.5 h-3.5 text-accent" />
              <span className="text-sm font-medium text-accent">Web3 Identity Registry</span>
            </div>
          </motion.div>

          <motion.h1
            className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-primary-foreground mb-5 max-w-5xl mx-auto leading-[1.06]"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          >
            Verify Your Identity for{" "}
            <span className="text-gradient">Web3 Wallets</span>
          </motion.h1>

          <motion.p
            className="text-base sm:text-lg md:text-xl text-primary-foreground/70 max-w-2xl mx-auto mb-8 md:mb-10 leading-relaxed"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            A private, secure platform for KYC-verified wallet verification. 
            Prove wallet ownership while keeping your identity encrypted and protected.
          </motion.p>

          <motion.div
            className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <Button variant="accent" size="xl" asChild>
              <Link to="/auth?mode=signup">
                Get Started
                <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
            </Button>
            <Button variant="hero-outline" size="xl" onClick={handleLearnMore}>
              Learn More
            </Button>
          </motion.div>

          {/* Stats bar */}
          <motion.div
            className="mt-12 md:mt-16 grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 max-w-3xl mx-auto"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            {stats.map((stat) => (
              <div key={stat.label} className="text-center">
                <p className="font-display text-2xl md:text-3xl font-bold text-primary-foreground">{stat.value}</p>
                <p className="text-xs text-primary-foreground/40 mt-1 uppercase tracking-widest">{stat.label}</p>
              </div>
            ))}
          </motion.div>

          <motion.div
            className="mt-7 sm:mt-8 mx-auto max-w-4xl"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="rounded-2xl border border-primary-foreground/20 bg-primary-foreground/[0.06] backdrop-blur-md px-4 py-4 sm:px-5 sm:py-5">
              <p className="text-[11px] uppercase tracking-[0.18em] text-primary-foreground/45 mb-3">
                Quick Links
              </p>
              <div className="flex flex-wrap justify-center gap-2 sm:gap-2.5 max-w-full">
                {quickLinks.map((item) => (
                  <Button
                    key={item.label}
                    asChild
                    variant="outline"
                    size="default"
                    className="min-h-11 px-3 sm:px-4 rounded-xl border-primary-foreground/20 bg-primary-foreground/[0.06] text-primary-foreground hover:bg-primary-foreground/[0.14] text-xs sm:text-sm"
                  >
                    <Link to={item.to} className="text-center leading-snug">
                      {item.label}
                    </Link>
                  </Button>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        {/* Bottom fade */}
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background to-transparent" />
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="section-pad bg-background relative">
        <div className="page-container">
          <motion.div
            className="text-center mb-12 sm:mb-16 md:mb-20"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={fadeUp}
            custom={0}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/8 border border-accent/15 mb-5">
              <span className="text-xs font-semibold text-accent tracking-wider uppercase">Simple Process</span>
            </div>
            <h2 className="section-title px-1">How It Works</h2>
            <p className="section-subtitle mt-4 max-w-lg mx-auto">
              Three simple steps to verify your identity for your Web3 wallet securely.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6 md:gap-7 max-w-5xl mx-auto relative">
            {/* Connection line */}
            <div className="hidden md:block absolute top-24 left-[20%] right-[20%] h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent" />
            
            {steps.map((step, i) => (
              <motion.div
                key={step.step}
                className="glass-card rounded-2xl p-7 text-center group relative"
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
                custom={i + 1}
              >
                <div className="text-6xl font-display font-bold text-accent/8 mb-2 select-none">{step.step}</div>
                <div className="w-16 h-16 rounded-2xl gradient-accent flex items-center justify-center mx-auto mb-6 shadow-[var(--shadow-accent)] group-hover:shadow-[var(--shadow-lg)] transition-shadow duration-500">
                  <step.icon className="w-7 h-7 text-accent-foreground" />
                </div>
                <h3 className="font-display font-bold text-xl text-foreground mb-3">{step.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{step.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="section-pad bg-muted/35 relative overflow-hidden">
        <div className="absolute inset-0 grid-pattern opacity-25" />
        <div className="page-container relative">
          <motion.div
            className="text-center mb-12 sm:mb-16 md:mb-20"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={fadeUp}
            custom={0}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/8 border border-accent/15 mb-5">
              <span className="text-xs font-semibold text-accent tracking-wider uppercase">Enterprise Security</span>
            </div>
            <h2 className="section-title px-1">Built for Trust</h2>
            <p className="section-subtitle mt-4 max-w-lg mx-auto">
              Every layer of FIU ID is designed with security and compliance in mind.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6 max-w-6xl mx-auto" id="security">
            {features.map((feature, i) => (
              <motion.div
                key={feature.title}
                className="glass-card rounded-2xl p-7 group"
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
                custom={i}
              >
                <div className="w-12 h-12 rounded-xl bg-accent/8 border border-accent/10 flex items-center justify-center mb-5 group-hover:bg-accent/15 group-hover:border-accent/20 transition-all duration-300">
                  <feature.icon className="w-5 h-5 text-accent" />
                </div>
                <h3 className="font-display font-bold text-lg text-foreground mb-3">{feature.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="section-pad bg-background">
        <div className="page-container">
          <motion.div
            className="gradient-hero rounded-3xl p-8 sm:p-10 md:p-14 lg:p-16 text-center max-w-5xl mx-auto relative overflow-hidden"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={fadeUp}
            custom={0}
          >
            <div className="hero-glow top-0 right-0" />
            <div className="hero-glow bottom-0 left-0" style={{ animationDelay: '2s' }} />
            <div className="absolute inset-0 grid-pattern opacity-20" />
            
            <div className="relative">
              <div className="w-16 h-16 rounded-2xl gradient-accent flex items-center justify-center mx-auto mb-8 shadow-[var(--shadow-accent)]">
                <CheckCircle2 className="w-7 h-7 text-accent-foreground" />
              </div>
              <h2 className="font-display text-3xl md:text-5xl font-bold text-primary-foreground mb-4">
                Ready to Verify Your Wallet?
              </h2>
              <p className="text-primary-foreground/55 mb-8 max-w-lg mx-auto text-lg">
                Join the secure identity wallet registry. Quick setup, enterprise-grade security.
              </p>
              <Button variant="accent" size="xl" asChild>
                <Link to="/auth?mode=signup">
                  Start Verification
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Index;
