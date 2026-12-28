// LoadingSpinner component
import React from 'react';

export const LoadingSpinner: React.FC = () => (
  <div className="flex justify-center items-center py-2">
    <div className="w-6 h-6 border-4 border-t-4 border-gray-300 rounded-full animate-spin"></div>
  </div>
);

