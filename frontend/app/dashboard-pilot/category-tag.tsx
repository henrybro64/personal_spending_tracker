"use client";

import { Tag, makeStyles } from "@fluentui/react-components";

const useStyles = makeStyles({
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
      media={
        <span
          aria-hidden
          className={styles.dot}
          style={{ backgroundColor: color }}
        />
      }
      size="small"
    >
      {label}
    </Tag>
  );
}
