import { mount } from '@/lib/mount';
import '@/components/home/home.css';
import { Hero } from '@/components/home/Hero';
import { AreaSections } from '@/components/home/areas/AreaSections';
import { ResearchSection, AboutSection } from '@/components/home/ClosingSections';

mount(<><Hero /><AreaSections /><ResearchSection /><AboutSection /></>);
