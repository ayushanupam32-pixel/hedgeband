import { Nav } from "@/components/Nav";
import { Closing, Footer, Harder, Method, Proof, Uses } from "@/components/sections/Evidence";
import { Approach, Hero, Problem, SimulatorSection, Tradeoff } from "@/components/sections/Story";
import { Wordmark } from "@/components/ui/bits";

export default function Page() {
  return (
    <>
      <a href="#main" className="btn btn-primary absolute left-4 top-2 z-50 -translate-y-20 focus:translate-y-0">Skip to content</a>
      <Nav brand={<Wordmark />} />
      <main id="main">
        <Hero />
        <Problem />
        <Tradeoff />
        <Approach />
        <SimulatorSection />
        <Proof />
        <Harder />
        <Method />
        <Uses />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
