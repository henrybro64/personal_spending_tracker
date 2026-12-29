"use client";

import { Tag, makeStyles } from "@fluentui/react-components";

const useStyles = makeStyles({
  tag: {
    maxWidth: "100%",
    height: "auto",
    minWidth: 0,
  },
  media: {
    marginLeft: "4px",
  },
  primaryText: {
    maxWidth: "100%",
    whiteSpace: "normal",
    overflowWrap: "normal",
    wordBreak: "normal",
  },
  dot: {
    width: "8px",
    height: "8px",
    borderRadius: "999px",
    display: "inline-block",
  },
});

export function CategoryTag({
  label,
  color,
}: Readonly<{
  label: string;
  color: string;
}>) {
  const styles = useStyles();
  return (
    <Tag
      appearance="outline"
      className={styles.tag}
      media={{
        className: styles.media,
        children: (
          <span
            aria-hidden
            className={styles.dot}
            style={{ backgroundColor: color }}
          />
        ),
      }}
      primaryText={{ className: styles.primaryText }}
      size="small"
      title={label}
    >
      {label}
    </Tag>
  );
}
