import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-4">
      <h1 className="text-6xl font-extrabold text-blue-500">404</h1>
      <p className="text-xl text-gray-300 mt-4">Page Not Found</p>
      <Link to="/" className="mt-6 text-sm text-blue-400 hover:text-blue-300 underline">
        Return to Dashboard
      </Link>
    </div>
  );
};
