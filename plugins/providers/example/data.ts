// Demo content: three open-licence Blender films. Replace this with your own source (an API, a site, a JSON file...).
const BUCKET = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample";

export interface DemoItem { id: string; title: string; image: string; description: string; video: string }

export const ITEMS: DemoItem[] = [
  { id: "bbb", title: "Big Buck Bunny", image: `${BUCKET}/images/BigBuckBunny.jpg`, video: `${BUCKET}/BigBuckBunny.mp4`,
    description: "A giant rabbit takes revenge on three bullying rodents. Open movie by the Blender Foundation." },
  { id: "sintel", title: "Sintel", image: `${BUCKET}/images/Sintel.jpg`, video: `${BUCKET}/Sintel.mp4`,
    description: "A young woman searches the world for the dragon she lost. Open movie by the Blender Foundation." },
  { id: "ed", title: "Elephants Dream", image: `${BUCKET}/images/ElephantsDream.jpg`, video: `${BUCKET}/ElephantsDream.mp4`,
    description: "Two strange characters explore a surreal mechanical world. The first Blender open movie." },
];
