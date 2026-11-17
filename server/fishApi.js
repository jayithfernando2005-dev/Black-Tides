function fishApiUrl() {
  return process.env.FISH_API_URL || "https://marcconrad.com/uob/fish/api.php";
}

async function getFishPuzzle() {
  const response = await fetch(fishApiUrl());          // an HTTP GET request
  if (!response.ok) {
    throw new Error("Fish API answered with status " + response.status);
  }
  const data = await response.json();                  // { question, fish, chest }
  return {
    image: data.question,
    fish: Number(data.fish),
    chest: Number(data.chest)
  };
}

module.exports = { getFishPuzzle };
