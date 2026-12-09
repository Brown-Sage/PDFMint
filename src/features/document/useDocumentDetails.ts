import { useEffect, useState } from "react";

export function useDocumentDetails<Source, Details>(source: Source, read: (source: Source) => Promise<Details>) {
  const [details, setDetails] = useState<Details>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void read(source).then((value) => {
      if (active) setDetails(value);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [read, source]);
  return { details, failed };
}
