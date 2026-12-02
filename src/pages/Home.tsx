import React from 'react';
import { Container } from '../components/layout/Container';
import { PageShell } from '../components/layout/PageShell';
import { HomeHero } from '../components/home/HomeHero';
import { HomeLatestBlog } from '../components/home/HomeLatestBlog';

export const Home: React.FC = () => {
  return (
    <PageShell className="!min-h-0 flex-1 flex flex-col items-center justify-center !pt-2 !pb-4 sm:!pt-4 sm:!pb-6 w-full">
      <Container size="default" className="w-full">
        <HomeHero />
        <HomeLatestBlog />
      </Container>
    </PageShell>
  );
};
