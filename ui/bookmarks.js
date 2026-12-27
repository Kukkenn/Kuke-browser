function readBookmarks(text) {
  try {
    const values = JSON.parse(text);
    if (!Array.isArray(values)) return [];
    return [...new Set(values.flatMap((value) => {
      if (typeof value !== "string") return [];
      try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:" ? [url.href] : [];
      } catch {
        return [];
      }
    }))];
  } catch {
    return [];
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { readBookmarks };
} else {
  const list = document.getElementById("list");
  const bookmarks = readBookmarks(localStorage.getItem("kuke.bookmarks") || "[]");
  if (bookmarks.length) {
    for (const url of bookmarks) {
      const row = document.createElement("div");
      row.className = "row";
      const link = document.createElement("a");
      link.href = url;
      link.textContent = url;
      row.append(link);
      list.append(row);
    }
  } else {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Brak zakładek. Kliknij gwiazdkę przy adresie strony.";
    list.append(empty);
  }
}
