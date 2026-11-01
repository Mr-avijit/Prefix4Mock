import React from "react";
import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import ExamExplorer from "@/components/landing/ExamExplorer";
import LiveMocks from "@/components/landing/LiveMocks";
import HowItWorks from "@/components/landing/HowItWorks";
import Features from "@/components/landing/Features";
import Pricing from "@/components/landing/Pricing";
import ExpertShowcase from "@/components/landing/ExpertShowcase";
import Testimonials from "@/components/landing/Testimonials";
import FAQ from "@/components/landing/FAQ";
import FinalCTA from "@/components/landing/FinalCTA";
import Footer from "@/components/landing/Footer";

// AuthModal is managed by Navbar (which owns the open/close state and
// listens for "trigger_auth_modal" custom events dispatched by Hero, FinalCTA etc.)

export default function Home() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-background text-foreground transition-colors duration-300">
        {/* 1. Hero */}
        <Hero />
        {/* 2. Choose Your Goal */}
        <ExamExplorer />
        {/* 3. Live Mock Tests */}
        <LiveMocks />
        {/* 4. How Prefix4Mock Works */}
        <HowItWorks />
        {/* 5. Feature / Academic Success */}
        <Features />
        {/* 6. Pricing Plans */}
        <Pricing />
        {/* 7. Expert Showcase */}
        <ExpertShowcase />
        {/* 8. Testimonials */}
        <Testimonials />
        {/* 9. FAQ */}
        <FAQ />
        {/* 10. Final CTA */}
        <FinalCTA />
      </main>
      <Footer />
    </>
  );
}

export const dynamic = "force-static";
