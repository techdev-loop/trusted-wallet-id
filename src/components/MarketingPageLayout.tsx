import type { ReactNode } from "react";
import FIUlinkPageLayout from "@/components/landing/FIUlinkPageLayout";
import type { FIUlinkNavKey } from "@/components/landing/FIUlinkSiteChrome";

interface MarketingPageLayoutProps {
  title: string;
  description?: string;
  eyebrow?: string;
  updatedAt?: string;
  navActive?: FIUlinkNavKey;
  children: ReactNode;
}

const MarketingPageLayout = ({
  title,
  description,
  eyebrow = "Information",
  updatedAt,
  navActive,
  children,
}: MarketingPageLayoutProps) => (
  <FIUlinkPageLayout
    eyebrow={eyebrow}
    title={title}
    description={description}
    updatedAt={updatedAt}
    navActive={navActive}
  >
    <div className="fl-prose">{children}</div>
  </FIUlinkPageLayout>
);

export default MarketingPageLayout;
