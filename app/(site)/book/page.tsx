import type { Metadata } from "next";
import { FlipbookExperience } from "@/components/book/FlipbookExperience";
import "./book.css";

export const metadata: Metadata = {
  title: "Intentional Intelligence — Digital Lecture Book",
  description:
    "Read, explore and download the 65th Inaugural Lecture of Nasarawa State University, Keffi, delivered by Professor Rashidah Funke Olanrewaju.",
  openGraph: {
    title: "Intentional Intelligence — Digital Lecture Book",
    description: "From Digital Trust to Human Flourishing · 65th Inaugural Lecture, NSUK.",
    images: ["/brand/banner.jpg"],
  },
};

export default function BookPage() {
  return <FlipbookExperience />;
}
