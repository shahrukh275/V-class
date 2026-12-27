fn main() {
    cc::Build::new()
        .cpp(true)
        .std("c++17")
        .file("cpp/audio_codec.cpp")
        .compile("vclass_audio_codec");
    println!("cargo:rerun-if-changed=cpp/audio_codec.cpp");
}
