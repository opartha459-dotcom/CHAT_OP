import { useState, useCallback } from 'react';
import { apiRequest } from '../services/apiClient';

/**
 * Reusable hook for managing async API state (data, loading, error).
 * Keeps fetch/error/state logic out of presentational UI components.
 */
export function useApiRequest(initialData = null) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const execute = useCallback(async (path, options = {}) => {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest(path, options);
      setData(result);
      return result;
    } catch (err) {
      setError(err?.message || 'Something went wrong.');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    setData(initialData);
    setError('');
    setLoading(false);
  }, [initialData]);

  return { data, setData, loading, error, setError, execute, reset };
}
