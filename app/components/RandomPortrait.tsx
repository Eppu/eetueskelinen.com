"use client";

import { useLayoutEffect, useState } from "react";
import Image from "next/image";
import Image1 from "@/public/images/eetu1.jpg";
import Image2 from "@/public/images/eetu2.jpg";

const images = [Image1, Image2];

// The page is prerendered, so the photo has to be picked in the browser to vary between
// visits. Both are in the HTML but hidden, and lazy loading means only the picked one is
// downloaded. The wrapper holds the space until then, so nothing shifts.
export default function RandomPortrait() {
  const [picked, setPicked] = useState<(typeof images)[number] | null>(null);

  useLayoutEffect(() => {
    setPicked(images[Math.floor(Math.random() * images.length)]);
  }, []);

  return (
    <div className="w-full max-w-[500px] aspect-[1000/1247]">
      {images.map((image) => (
        <Image
          key={image.src}
          src={image}
          loading="lazy"
          placeholder="blur"
          alt="Eetu Eskelinen"
          width={500}
          className={`w-full rounded-lg ${image === picked ? "" : "hidden"}`}
        />
      ))}
    </div>
  );
}
