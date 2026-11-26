import React from "react";
import { Platform } from "react-native";

type Props = {
  value: Date;
  minimumDate?: Date;
  onChange: (date: Date) => void;
};

export function WebDateInput({ value, minimumDate, onChange }: Props) {
  if (Platform.OS !== "web") return null;

  const toDateInputValue = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  return React.createElement("input", {
    type: "date",
    value: toDateInputValue(value),
    min: minimumDate ? toDateInputValue(minimumDate) : undefined,
    "aria-label": "Ngày nhận",
    onChange: (event: { target: { value: string } }) => {
      const [year, month, day] = event.target.value.split("-").map(Number);
      if (!year || !month || !day) return;
      onChange(new Date(year, month - 1, day));
    },
    style: {
      width: "100%",
      height: 38,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "inherit",
      fontFamily: "inherit",
      fontSize: "14px",
      fontWeight: "500",
      cursor: "pointer",
      padding: "0 11px",
    },
  });
}
