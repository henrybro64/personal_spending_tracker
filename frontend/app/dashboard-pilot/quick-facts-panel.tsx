"use client";

import {
  Body1,
  Caption1,
  Card,
  Tag,
  Title2,
  makeStyles,
  mergeClasses,
  shorthands,
  tokens,
} from "@fluentui/react-components";

import { translate } from "../messages";
import { useLocale } from "../locale-provider";
import { CategoryTag } from "./category-tag";
import {
  QUICK_FACTS_EMPTY,
  formatQuickFactCount,
  formatQuickFactCurrency,
  newestUploadTimestamp,
  safeDisplayText,
  topCategoryFromBreakdown,
} from "./quick-facts";

const useStyles = makeStyles({
  card: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: "var(--pst-card-shadow)",
    ...shorthands.border("1px", "solid", tokens.colorNeutralStroke2),
    ...shorthands.borderRadius(tokens.borderRadiusLarge),
    paddingTop: tokens.spacingVerticalL,
    paddingBottom: tokens.spacingVerticalL,
    paddingLeft: tokens.spacingHorizontalL,
    paddingRight: tokens.spacingHorizontalL,
  },
  lead: {
    color: tokens.colorNeutralForeground2,
  },
  facts: {
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: tokens.spacingVerticalM,
    "@media (min-width: 640px) and (max-width: 1279px)": {
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    },
    "@media (min-width: 960px) and (max-width: 1279px)": {
      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    },
  },
  fact: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    minWidth: 0,
  },
  label: {
    color: tokens.colorNeutralForeground3,
  },
  value: {
    color: tokens.colorNeutralForeground1,
    overflowWrap: "anywhere",
  },
  tags: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
  },
});

type QuickFactsPanelProps = {
  activeCurrency: "USD" | "TWD";
  amountFilterLabel: string;
  categoryBreakdown: Array<{
    category: string;
    total: number;
    color?: string;
  }>;
  className?: string;
  formatCount: (value: number) => string;
  formatCurrency: (amount: number, currency: string) => string;
  formatUploadDate: (uploadedAt: string) => string;
  hasDashboardSnapshot: boolean;
  isLoading: boolean;
  locale: ReturnType<typeof useLocale>["locale"];
  metrics?: {
    selection_net?: number;
    selection_spend?: number;
    selection_refunds?: number;
    selection_average?: number;
    model_total_in_active_currency?: number;
  } | null;
  onClearAmountFilter: () => void;
  onClearMerchant: () => void;
  onClearSearch: () => void;
  searchQuery: string;
  selectedMerchant: string | null;
  statementCount: unknown;
  timeRangeLabel: string;
  transactionCount: unknown;
  uploads: Array<{ uploaded_at?: string }>;
  uploadsReady: boolean;
};

function Fact({
  label,
  value,
}: Readonly<{
  label: string;
  value: string;
}>) {
  const styles = useStyles();
  return (
    <div className={styles.fact}>
      <Caption1 className={styles.label}>{label}</Caption1>
      <Body1 className={styles.value}>{safeDisplayText(value)}</Body1>
    </div>
  );
}

export function QuickFactsPanel(props: QuickFactsPanelProps) {
  const styles = useStyles();
  const waiting = !props.hasDashboardSnapshot;
  const formatCurrency = (amount: number) =>
    props.formatCurrency(amount, props.activeCurrency);
  const topCategory = waiting
    ? null
    : topCategoryFromBreakdown(props.categoryBreakdown);
  const topCategoryColor =
    props.categoryBreakdown.find(
      (item) => item.category === topCategory?.category
    )?.color ?? "#6b7dd6";
  const newestUpload = props.uploadsReady
    ? newestUploadTimestamp(props.uploads)
    : null;
  const lastImport = !props.uploadsReady
    ? translate(props.locale, "waiting")
    : newestUpload
      ? safeDisplayText(props.formatUploadDate(newestUpload))
      : translate(props.locale, "quickFactsNoImport");

  const net = waiting
    ? QUICK_FACTS_EMPTY
    : formatQuickFactCurrency(props.metrics?.selection_net, formatCurrency);
  const spend = waiting
    ? QUICK_FACTS_EMPTY
    : formatQuickFactCurrency(props.metrics?.selection_spend, formatCurrency);
  const refunds = waiting
    ? QUICK_FACTS_EMPTY
    : formatQuickFactCurrency(props.metrics?.selection_refunds, formatCurrency);
  const average = waiting
    ? QUICK_FACTS_EMPTY
    : formatQuickFactCurrency(props.metrics?.selection_average, formatCurrency);
  const storedModel = waiting
    ? QUICK_FACTS_EMPTY
    : formatQuickFactCurrency(
        props.metrics?.model_total_in_active_currency,
        formatCurrency
      );
  const transactions = waiting
    ? QUICK_FACTS_EMPTY
    : formatQuickFactCount(props.transactionCount, props.formatCount);
  const statements = waiting
    ? QUICK_FACTS_EMPTY
    : formatQuickFactCount(props.statementCount, props.formatCount);

  const filterTags: Array<{
    key: string;
    label: string;
    onDismiss?: () => void;
  }> = [
    {
      key: "range",
      label: props.timeRangeLabel,
    },
  ];
  if (props.amountFilterLabel) {
    filterTags.push({
      key: "amount",
      label: props.amountFilterLabel,
      onDismiss: props.onClearAmountFilter,
    });
  }
  if (props.selectedMerchant) {
    filterTags.push({
      key: "merchant",
      label: props.selectedMerchant,
      onDismiss: props.onClearMerchant,
    });
  }
  if (props.searchQuery.trim()) {
    filterTags.push({
      key: "search",
      label: props.searchQuery.trim(),
      onDismiss: props.onClearSearch,
    });
  }

  return (
    <Card
      className={mergeClasses(styles.card, props.className)}
      data-testid="dashboard-quick-facts"
    >
      <Title2>{translate(props.locale, "quickFactsTitle")}</Title2>
      <Body1 className={styles.lead}>
        {translate(props.locale, "quickFactsLead")}
      </Body1>
      <div className={styles.facts}>
        <Fact
          label={translate(props.locale, "quickFactsNet")}
          value={net}
        />
        <Fact
          label={translate(props.locale, "quickFactsSpendRefunds")}
          value={
            waiting ? QUICK_FACTS_EMPTY : `${spend} / ${refunds}`
          }
        />
        <Fact
          label={translate(props.locale, "quickFactsTransactions")}
          value={transactions}
        />
        <Fact
          label={translate(props.locale, "quickFactsAverage")}
          value={average}
        />
        <div className={styles.fact}>
          <Caption1 className={styles.label}>
            {translate(props.locale, "quickFactsTopCategory")}
          </Caption1>
          {topCategory ? (
            <CategoryTag color={topCategoryColor} label={topCategory.category} />
          ) : (
            <Body1 className={styles.value}>
              {waiting
                ? QUICK_FACTS_EMPTY
                : translate(props.locale, "quickFactsNoCategory")}
            </Body1>
          )}
        </div>
        <Fact
          label={translate(props.locale, "quickFactsLastImport")}
          value={lastImport}
        />
        <Fact
          label={translate(props.locale, "quickFactsStoredModel")}
          value={storedModel}
        />
        <Fact
          label={translate(props.locale, "quickFactsStatementCount")}
          value={statements}
        />
        <div className={styles.fact}>
          <Caption1 className={styles.label}>
            {translate(props.locale, "quickFactsActiveFilters")}
          </Caption1>
          {filterTags.length > 0 ? (
            <div className={styles.tags}>
              {filterTags.map((tag) => (
                <Tag
                  appearance="outline"
                  dismissible={Boolean(tag.onDismiss)}
                  key={tag.key}
                  onClick={tag.onDismiss}
                  size="small"
                >
                  {safeDisplayText(tag.label)}
                </Tag>
              ))}
            </div>
          ) : (
            <Body1 className={styles.value}>
              {translate(props.locale, "quickFactsNoFilters")}
            </Body1>
          )}
        </div>
      </div>
    </Card>
  );
}
