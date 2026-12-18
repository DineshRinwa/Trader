import React, { createContext, useContext, useState, useMemo } from 'react';

const FilterContext = createContext(null);

export function FilterProvider({ children }) {
  const [selectedPatternId, setSelectedPatternId] = useState('ALL');
  const [selectedPeriod, setSelectedPeriod] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  const value = useMemo(
    () => ({
      selectedPatternId,
      setSelectedPatternId,
      selectedPeriod,
      setSelectedPeriod,
      selectedDate,
      setSelectedDate,
    }),
    [selectedPatternId, selectedPeriod, selectedDate]
  );

  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
}

export function useFilters() {
  const context = useContext(FilterContext);
  if (!context) {
    throw new Error('useFilters must be used within a FilterProvider');
  }
  return context;
}

