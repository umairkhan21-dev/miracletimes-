"use client";

import { NewsImage } from "@/components/NewsImage";
import { useEffect, useState } from "react";

type StoryGalleryProps = {
  images: string[];
  alt: string;
  caption?: string;
  position?: string;
};

export function StoryGallery({
  images,
  alt,
  caption,
  position,
}: StoryGalleryProps) {
  const gallery = images.filter(Boolean);
  const galleryKey = gallery.join("\n");
  const [active, setActive] = useState(0);

  useEffect(() => {
    setActive(0);
  }, [galleryKey]);

  if (!gallery.length) return null;

  const src = gallery[Math.min(active, gallery.length - 1)];

  return (
    <figure className="story-figure">
      <div className="media media-lead">
        <NewsImage
          src={src}
          alt={alt}
          priority={active === 0}
          position={position}
          sizes="(max-width: 760px) 100vw, 760px"
        />
      </div>
      {gallery.length > 1 ? (
        <div className="story-thumbs" role="list">
          {gallery.map((url, index) => (
            <button
              key={`${url}-${index}`}
              type="button"
              role="listitem"
              className={`story-thumb${index === active ? " is-active" : ""}`}
              aria-label={`Show image ${index + 1} of ${gallery.length}`}
              aria-pressed={index === active}
              onClick={() => setActive(index)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" />
            </button>
          ))}
        </div>
      ) : null}
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
