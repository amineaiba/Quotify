import { useState } from "react";
import { Closing } from "./Closing";
import type { BusinessId } from "./examples";
import { HeldReply } from "./HeldReply";
import { Hero } from "./Hero";
import "./landing.css";
import { LandingHeader, type ThemeProps } from "./LandingHeader";
import { PriceList } from "./PriceList";

export function Landing(props: ThemeProps) {
  const [business, setBusiness] = useState<BusinessId>("print");

  return (
    <>
      <LandingHeader {...props} />
      <main>
        <Hero business={business} onBusinessChange={setBusiness} />
        <PriceList business={business} />
        <HeldReply />
        <Closing />
      </main>
    </>
  );
}
