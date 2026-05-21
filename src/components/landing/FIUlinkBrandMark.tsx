type FIUlinkBrandMarkProps = {
  strokeLight?: string;
  strokeDark?: string;
};

export default function FIUlinkBrandMark({
  strokeLight = "#B8954B",
  strokeDark = "#0A1628",
}: FIUlinkBrandMarkProps) {
  return (
    <svg className="fl-brand-mark" viewBox="0 0 32 32" fill="none" aria-hidden>
      <circle cx="12" cy="16" r="7" stroke={strokeLight} strokeWidth="1.6" />
      <circle cx="20" cy="16" r="7" stroke={strokeDark} strokeWidth="1.6" />
    </svg>
  );
}
