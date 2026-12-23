import "./cover.css";
import { Capsule, Clerk } from "./post-art";

/** The clerk with a sealed one, and the tube running past his window. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill="#1f4a52" />
      <path d="M0 0h400v24H0z" fill="#f1e6cf" />
      <path d="M0 276h400v24H0z" fill="#0f262b" />
      <rect x="30" y="38" width="248" height="226" rx="9" fill="#c49a52" />
      <svg
        x="38"
        y="46"
        width="232"
        height="210"
        viewBox="0 0 440 400"
        preserveAspectRatio="xMidYMid slice"
      >
        <Clerk mood="puzzled" />
      </svg>
      <g className="ho-cover-capsule">
        <svg x="300" y="104" width="52" height="80">
          <Capsule sealed />
        </svg>
      </g>
      <path d="M294 0h64v300h-64z" fill="#fff" opacity="0.14" />
      <path d="M294 0h5v300h-5zM353 0h5v300h-5z" fill="#8fb4b5" />
      <path d="M306 0h6v300h-6z" fill="#fff" opacity="0.4" />
      <path d="M288 84h76v9h-76zM288 196h76v9h-76z" fill="#c49a52" />
    </svg>
  );
}
