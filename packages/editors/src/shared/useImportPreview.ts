import { useCallback, useState } from 'react';
import type { WorkflowModel } from '../workflow/types.js';

export function useImportPreview() {
  const [state, setState] = useState<{ importText: string; preview: WorkflowModel | null }>({ importText: '', preview: null });
  const setImportText = useCallback((importText: string) => {
    setState((current) => (current.importText === importText ? current : { importText, preview: null }));
  }, []);
  const setPreview = (preview: WorkflowModel | null) => setState({ importText: state.importText, preview });
  return { ...state, setImportText, setPreview };
}
