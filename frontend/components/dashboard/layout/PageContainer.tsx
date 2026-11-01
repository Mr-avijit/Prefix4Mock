import React from "react";

interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
}

export default function PageContainer({ children, className = "" }: PageContainerProps) {
  return (
    <div className={`p-4 sm:p-5 lg:p-6 w-full ${className}`}>
      {children}
    </div>
  );
}
