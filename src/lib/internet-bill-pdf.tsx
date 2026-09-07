import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";

/**
 * A fully data-driven "subscription / internet bill" PDF. Every piece of
 * branding — logo, biller name, tagline, VAT number, footer, colours — comes
 * from the caller. Nothing about any particular provider is baked in here.
 */
export interface InternetBillData {
  logoUrl?: string;
  brandTagline?: string; // shown under the logo (header) and in the footer
  documentTitle?: string; // top-right, e.g. "Invoice"
  accentColor?: string; // headline / "total payable" colour

  greetingTitle?: string; // e.g. "Thank you, for being with us!"
  greetingSubtitle?: string;

  currencyPrefix: string; // e.g. "TK."
  currencyWord?: string; // e.g. "Taka" — used in the amount-in-words line

  dueDate?: string;

  // Billing to (the customer)
  idLabel?: string; // label for the account id row, e.g. "ACCOUNT ID"
  idValue?: string;
  customerName: string;
  customerEmail?: string;
  customerAddress?: string;
  billPeriod?: string;

  // Biller (issuer) meta
  billerName: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  vatRegNumber?: string;

  // Bill details
  description?: string; // e.g. "Monthly Subscription Fee"
  packageName?: string; // e.g. "125 Mbps Unlimited"
  total: number; // gross, tax-inclusive
  vatPercent: number; // e.g. 5
  previousBalance?: number;

  amountInWordsOverride?: string;

  noteText?: string;

  // Footer
  supportPhone?: string;
  footerAddress?: string;
  footerEmail?: string;
  footerPhone?: string; // e.g. "Phone: +88 02 9882314, Fax: +88 0992732"
}

const INK = "#1f2937";
const HEAD = "#111827";
const MUTED = "#6b7280";
const LABEL = "#9ca3af";
const LINE = "#e5e7eb";
const BAND = "#f6f6f6";
const DEFAULT_ACCENT = "#8a2d3b";

const s = StyleSheet.create({
  page: {
    paddingTop: 34,
    paddingHorizontal: 44,
    paddingBottom: 30,
    fontSize: 9.5,
    color: INK,
    fontFamily: "Times-Roman",
    lineHeight: 1.4,
  },

  // Header
  header: {
    paddingHorizontal: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  logo: {
    maxHeight: 44,
    objectFit: "contain",
    objectPositionX: 0,
    alignSelf: "flex-start",
  },
  headerTagline: {
    fontFamily: "Times-Roman",
    fontSize: 8,
    color: MUTED,
    marginTop: 6,
    maxWidth: 260,
  },
  docTitle: {
    fontSize: 18,
    fontFamily: "Times-Bold",
    color: HEAD,
  },

  // Greeting band
  band: {
    marginTop: 16,
    backgroundColor: BAND,
    borderRadius: 4,
    paddingVertical: 16,
    paddingHorizontal: 44,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  greetTitle: { fontSize: 16, fontFamily: "Times-Bold", color: HEAD },
  greetSub: {
    fontFamily: "Times-Roman",
    fontSize: 9,
    color: MUTED,
    marginTop: 10,
    maxWidth: 300,
  },
  bandAmount: {
    fontSize: 20,
    fontFamily: "Times-Bold",
    color: HEAD,
    textAlign: "right",
  },
  bandDue: {
    fontFamily: "Times-Roman",
    fontSize: 9,
    color: MUTED,
    marginTop: 10,
    textAlign: "right",
  },
  bandDueValue: { color: HEAD, fontFamily: "Times-Bold" },

  // Parties
  parties: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 20,
    paddingHorizontal: 40,
  },
  partyCol: { width: "48%" },
  sectionTitle: {
    fontSize: 13,
    fontFamily: "Times-Bold",
    color: HEAD,
    marginBottom: 11,
  },
  row: { flexDirection: "row", marginBottom: 6 },
  rowLabel: {
    width: 96,
    fontFamily: "Times-Roman",
    fontSize: 7.5,
    color: LABEL,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    paddingTop: 1.5,
  },
  rowValue: { flex: 1, fontSize: 10, color: INK },

  // Details block
  details: {
    marginTop: 20,
    backgroundColor: BAND,
    borderRadius: 4,
    paddingVertical: 17,
    paddingHorizontal: 56,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8.5,
  },
  detailLabel: {
    fontFamily: "Times-Roman",
    fontSize: 8,
    color: LABEL,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingTop: 2,
  },
  detailValue: {
    fontSize: 10.5,
    fontFamily: "Times-Bold",
    color: HEAD,
    textAlign: "right",
  },
  divider: { height: 1, backgroundColor: LINE, marginVertical: 11 },

  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 7,
  },
  totalLabel: { fontSize: 13, fontFamily: "Times-Bold", color: HEAD },
  totalValue: { fontSize: 12.5, fontFamily: "Times-Bold", color: HEAD },
  subRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  subLabel: { fontFamily: "Helvetica", fontSize: 9, color: MUTED },
  subValue: { fontSize: 10, fontFamily: "Times-Bold", color: INK },

  payableRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  payableLabel: { fontSize: 15, fontFamily: "Times-Bold" },
  payableValue: { fontSize: 15, fontFamily: "Times-Bold" },
  words: {
    fontFamily: "Times-Roman",
    fontSize: 9,
    color: MUTED,
    marginTop: 6,
  },

  note: {
    fontFamily: "Times-Roman",
    fontSize: 9,
    color: MUTED,
    marginTop: 16,
    paddingHorizontal: 40,
  },

  // Footer
  footer: {
    marginTop: 22,
    paddingHorizontal: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  // Height-only sizing + left align: the box hugs the logo so a square/narrow
  // mark isn't centered (which read as an indent) — it sits flush left.
  footerLogo: {
    maxHeight: 30,
    objectFit: "contain",
    objectPositionX: 0,
    alignSelf: "flex-start",
  },
  footerText: {
    fontFamily: "Times-Roman",
    fontSize: 8,
    color: MUTED,
    marginTop: 4,
    maxWidth: 210,
  },
  footerBold: { fontFamily: "Times-Bold", color: INK },
  footerRight: { width: 200, alignItems: "flex-start" },
  footerRightText: {
    fontFamily: "Times-Roman",
    fontSize: 8,
    color: MUTED,
    marginBottom: 2,
  },
});

const ONES = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

function threeDigits(n: number): string {
  const parts: string[] = [];
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  if (hundred) parts.push(`${ONES[hundred]} hundred`);
  if (rest) {
    if (rest < 20) parts.push(ONES[rest]);
    else {
      const t = TENS[Math.floor(rest / 10)];
      const o = rest % 10;
      parts.push(o ? `${t}-${ONES[o]}` : t);
    }
  }
  return parts.join(" and ");
}

/** Converts a non-negative integer to English words (no currency suffix). */
export function numberToWords(value: number): string {
  const n = Math.floor(Math.abs(value));
  if (n === 0) return "zero";
  const scales = [
    { v: 1_000_000_000, w: "billion" },
    { v: 1_000_000, w: "million" },
    { v: 1_000, w: "thousand" },
    { v: 1, w: "" },
  ];
  let remaining = n;
  const chunks: string[] = [];
  for (const { v, w } of scales) {
    if (remaining >= v) {
      const count = Math.floor(remaining / v);
      remaining %= v;
      chunks.push(w ? `${threeDigits(count)} ${w}` : threeDigits(count));
    }
  }
  return chunks.join(" ").replace(/\s+/g, " ").trim();
}

function titleCase(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function InternetBillDocument({ data }: { data: InternetBillData }) {
  const accent = data.accentColor || DEFAULT_ACCENT;
  const prefix = data.currencyPrefix || "";
  const money = (n: number) =>
    `${prefix} ${n.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`.trim();

  const total = Number.isFinite(data.total) ? data.total : 0;
  const vatPercent = Number.isFinite(data.vatPercent) ? data.vatPercent : 0;
  const net = vatPercent > 0 ? total / (1 + vatPercent / 100) : total;
  const vat = total - net;
  const previousBalance = data.previousBalance ?? 0;
  const totalPayable = total + previousBalance;

  const words =
    data.amountInWordsOverride?.trim() ||
    `${titleCase(numberToWords(Math.round(totalPayable)))} ${
      data.currencyWord || ""
    } Only`.replace(/\s+/g, " ").trim();

  const idLabel = data.idLabel?.trim() || "ACCOUNT ID";

  return (
    <Document
      title={`Bill ${data.invoiceNumber ?? ""}`.trim()}
      author={data.billerName}
      subject={data.documentTitle || "Invoice"}
    >
      <Page size="A4" style={s.page}>
        {/* Header */}
        <View style={s.header}>
          <View>
            {data.logoUrl ? <Image src={data.logoUrl} style={s.logo} /> : null}
            {data.brandTagline ? (
              <Text style={s.headerTagline}>{data.brandTagline}</Text>
            ) : null}
          </View>
          <Text style={s.docTitle}>{data.documentTitle || "Invoice"}</Text>
        </View>

        {/* Greeting band */}
        <View style={s.band}>
          <View style={{ flex: 1, paddingRight: 16 }}>
            {data.greetingTitle ? (
              <Text style={s.greetTitle}>{data.greetingTitle}</Text>
            ) : null}
            {data.greetingSubtitle ? (
              <Text style={s.greetSub}>{data.greetingSubtitle}</Text>
            ) : null}
          </View>
          <View>
            <Text style={s.bandAmount}>{money(totalPayable)}</Text>
            {data.dueDate ? (
              <Text style={s.bandDue}>
                Due date: <Text style={s.bandDueValue}>{data.dueDate}</Text>
              </Text>
            ) : null}
          </View>
        </View>

        {/* Parties */}
        <View style={s.parties}>
          <View style={s.partyCol}>
            <Text style={s.sectionTitle}>Billing to</Text>
            {data.idValue ? (
              <View style={s.row}>
                <Text style={s.rowLabel}>{idLabel}</Text>
                <Text style={[s.rowValue, { fontFamily: "Times-Bold" }]}>
                  {data.idValue}
                </Text>
              </View>
            ) : null}
            <View style={s.row}>
              <Text style={s.rowLabel}>User Name</Text>
              <Text style={s.rowValue}>{data.customerName}</Text>
            </View>
            {data.customerEmail ? (
              <View style={s.row}>
                <Text style={s.rowLabel}>Email</Text>
                <Text style={s.rowValue}>{data.customerEmail}</Text>
              </View>
            ) : null}
            {data.customerAddress ? (
              <View style={s.row}>
                <Text style={s.rowLabel}>Address</Text>
                <Text style={s.rowValue}>{data.customerAddress}</Text>
              </View>
            ) : null}
            {data.billPeriod ? (
              <View style={s.row}>
                <Text style={s.rowLabel}>Bill Period</Text>
                <Text style={s.rowValue}>{data.billPeriod}</Text>
              </View>
            ) : null}
          </View>

          <View style={s.partyCol}>
            <Text style={s.sectionTitle}>Biller</Text>
            <View style={s.row}>
              <Text style={s.rowLabel}>Name</Text>
              <Text style={s.rowValue}>{data.billerName}</Text>
            </View>
            {data.invoiceNumber ? (
              <View style={s.row}>
                <Text style={s.rowLabel}>Invoice Number</Text>
                <Text style={s.rowValue}>{data.invoiceNumber}</Text>
              </View>
            ) : null}
            {data.invoiceDate ? (
              <View style={s.row}>
                <Text style={s.rowLabel}>Invoice Date</Text>
                <Text style={s.rowValue}>{data.invoiceDate}</Text>
              </View>
            ) : null}
            {data.vatRegNumber ? (
              <View style={s.row}>
                <Text style={s.rowLabel}>VAT Reg Number</Text>
                <Text style={s.rowValue}>{data.vatRegNumber}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Details */}
        <View style={s.details} wrap={false}>
          {data.description ? (
            <View style={s.detailRow}>
              <Text style={s.detailLabel}>Description</Text>
              <Text style={s.detailValue}>{data.description}</Text>
            </View>
          ) : null}
          {data.packageName ? (
            <View style={s.detailRow}>
              <Text style={s.detailLabel}>Package</Text>
              <Text style={s.detailValue}>{data.packageName}</Text>
            </View>
          ) : null}
          <View style={s.detailRow}>
            <Text style={s.detailLabel}>Net Price</Text>
            <Text style={s.detailValue}>{money(net)}</Text>
          </View>
          <View style={[s.detailRow, { marginBottom: 0 }]}>
            <Text style={s.detailLabel}>VAT ({vatPercent}%)</Text>
            <Text style={s.detailValue}>{money(vat)}</Text>
          </View>

          <View style={s.divider} />

          <View style={s.totalRow}>
            <Text style={s.totalLabel}>Total</Text>
            <Text style={s.totalValue}>{money(total)}</Text>
          </View>
          <View style={s.subRow}>
            <Text style={s.subLabel}>Previous Balance</Text>
            <Text style={s.subValue}>{money(previousBalance)}</Text>
          </View>

          <View style={s.divider} />

          <View style={s.payableRow}>
            <Text style={[s.payableLabel, { color: accent }]}>
              Total Payable
            </Text>
            <Text style={[s.payableValue, { color: accent }]}>
              {money(totalPayable)}
            </Text>
          </View>
          <Text style={s.words}>{words}</Text>
        </View>

        {/* Note */}
        {data.noteText ? <Text style={s.note}>{data.noteText}</Text> : null}

        {/* Footer */}
        <View style={s.footer} wrap={false}>
          <View>
            {data.logoUrl ? (
              <Image src={data.logoUrl} style={s.footerLogo} />
            ) : null}
            {data.brandTagline ? (
              <Text style={s.footerText}>{data.brandTagline}</Text>
            ) : null}
            {data.supportPhone ? (
              <Text style={s.footerText}>
                24/7 Support{" "}
                <Text style={s.footerBold}>{data.supportPhone}</Text>
              </Text>
            ) : null}
          </View>
          <View style={s.footerRight}>
            {data.footerAddress ? (
              <Text style={s.footerRightText}>{data.footerAddress}</Text>
            ) : null}
            {data.footerEmail ? (
              <Text style={s.footerRightText}>{data.footerEmail}</Text>
            ) : null}
            {data.footerPhone ? (
              <Text style={s.footerRightText}>{data.footerPhone}</Text>
            ) : null}
          </View>
        </View>
      </Page>
    </Document>
  );
}

export function renderInternetBillPdf(
  data: InternetBillData,
): Promise<Buffer> {
  return renderToBuffer(<InternetBillDocument data={data} />);
}
