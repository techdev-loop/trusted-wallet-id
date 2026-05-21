import type { ReactNode } from "react";
import FIUlinkPageLayout from "@/components/landing/FIUlinkPageLayout";
import type { FIUlinkNavKey } from "@/components/landing/FIUlinkSiteChrome";

interface InfoPageLayoutProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  updatedAt?: string;
  navActive?: FIUlinkNavKey;
}

const InfoPageLayout = ({ eyebrow, title, description, children, updatedAt, navActive }: InfoPageLayoutProps) => (
  <FIUlinkPageLayout eyebrow={eyebrow} title={title} description={description} updatedAt={updatedAt} navActive={navActive}>
    <div className="fl-prose">{children}</div>
  </FIUlinkPageLayout>
);

export default InfoPageLayout;
